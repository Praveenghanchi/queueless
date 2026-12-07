import { prisma } from '../config/prisma.js';
import { getBusinessDate } from '../utils/dateUtils.js';

/**
 * Pure deterministic multi-counter wait simulation.
 * Models c parallel counters with currently serving remaining times and
 * simulates customersAhead tokens ahead of the target customer.
 *
 * @param {object} params
 * @param {number} params.customersAhead
 * @param {number} params.avgServiceMinutes
 * @param {number} params.activeCounters
 * @param {number[]} params.servingRemainingMinutes
 * @returns {number}
 */
export function simulateParallelCounterWait({
  customersAhead,
  avgServiceMinutes,
  activeCounters,
  servingRemainingMinutes = [],
}) {
  const ahead = Math.max(0, Math.floor(customersAhead));
  const avgDuration = Math.max(1, Number(avgServiceMinutes) || 10);
  const counters = Math.max(1, Math.floor(activeCounters));

  // Initialize c counter availability times (minutes from now).
  // Any counter without an active serving token starts free at 0.
  const sortedRemaining = [...servingRemainingMinutes]
    .map((m) => Math.max(1, Number(m) || 1))
    .sort((a, b) => a - b);

  const slots = Array.from({ length: counters }, (_, idx) =>
    idx < sortedRemaining.length ? sortedRemaining[idx] : 0,
  );

  // Assign each waiting customer ahead to the earliest-free counter.
  for (let i = 0; i < ahead; i += 1) {
    let minIdx = 0;
    for (let j = 1; j < slots.length; j += 1) {
      if (slots[j] < slots[minIdx]) {
        minIdx = j;
      }
    }
    slots[minIdx] += avgDuration;
  }

  return Math.round(Math.min(...slots));
}

/**
 * Computes smoothed historical + configured average service duration in minutes.
 */
async function computeEffectiveServiceDuration({
  businessId,
  queueId,
  configuredDuration,
  now,
}) {
  const baseline = Math.max(1, Number(configuredDuration) || 10);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const recentCompleted = await prisma.token.findMany({
    where: {
      businessId,
      session: { queueId },
      status: 'COMPLETED',
      serviceStartedAt: { not: null },
      completedAt: { gte: fourteenDaysAgo },
    },
    orderBy: { completedAt: 'desc' },
    take: 30,
    select: {
      serviceStartedAt: true,
      completedAt: true,
    },
  });

  if (recentCompleted.length === 0) {
    return {
      effectiveAvgDurationMinutes: baseline,
      historicalAvgDurationMinutes: null,
      historicalSampleCount: 0,
    };
  }

  const maxReasonable = Math.max(baseline * 4, 180);
  const durations = recentCompleted
    .map((row) => (row.completedAt.getTime() - row.serviceStartedAt.getTime()) / 60000)
    .filter((mins) => Number.isFinite(mins) && mins >= 0.5 && mins <= maxReasonable);

  if (durations.length === 0) {
    return {
      effectiveAvgDurationMinutes: baseline,
      historicalAvgDurationMinutes: null,
      historicalSampleCount: 0,
    };
  }

  const historicalAvg =
    durations.reduce((sum, val) => sum + val, 0) / durations.length;

  // Smooth blend: reaches 100% historical weight at >= 10 completed samples
  const historicalWeight = Math.min(durations.length, 10) / 10;
  const effectiveAvg =
    historicalAvg * historicalWeight + baseline * (1 - historicalWeight);

  return {
    effectiveAvgDurationMinutes: Number(Math.max(1, effectiveAvg).toFixed(1)),
    historicalAvgDurationMinutes: Number(historicalAvg.toFixed(1)),
    historicalSampleCount: durations.length,
  };
}

/**
 * Mathematical Smart Wait Engine (MVP).
 * Estimates approximate wait time using:
 * 1. Customers ahead
 * 2. Average/historical service duration
 * 3. Active staff/counters
 * 4. Currently serving/called tokens
 */
export async function calculateSmartWait({
  businessId,
  queueId,
  sessionId = null,
  customersAheadOverride = null,
  now = new Date(),
}) {
  const queue = await prisma.queue.findFirst({
    where: { id: queueId, businessId },
    include: {
      business: { select: { timezone: true } },
      service: { select: { estimatedDuration: true } },
    },
  });

  if (!queue) {
    return null;
  }

  let resolvedSessionId = sessionId;
  let sessionStatus = 'OPEN';

  if (!resolvedSessionId) {
    const { dateValue } = getBusinessDate(queue.business.timezone, now);
    const session = await prisma.queueSession.findUnique({
      where: {
        queueId_sessionDate: {
          queueId,
          sessionDate: dateValue,
        },
      },
      select: { id: true, status: true },
    });
    if (session) {
      resolvedSessionId = session.id;
      sessionStatus = session.status;
    }
  } else {
    const session = await prisma.queueSession.findUnique({
      where: { id: resolvedSessionId },
      select: { status: true },
    });
    if (session) {
      sessionStatus = session.status;
    }
  }

  const [durationInfo, activeAssignments, activeTokens, waitingCount] = await Promise.all([
    computeEffectiveServiceDuration({
      businessId,
      queueId,
      configuredDuration: queue.service.estimatedDuration,
      now,
    }),
    prisma.staffAssignment.count({
      where: {
        businessId,
        queueId,
        isActive: true,
        businessMember: { isActive: true },
      },
    }),
    resolvedSessionId
      ? prisma.token.findMany({
          where: {
            businessId,
            sessionId: resolvedSessionId,
            status: { in: ['SERVING', 'CALLED'] },
          },
          select: {
            status: true,
            calledAt: true,
            serviceStartedAt: true,
            assignedStaffId: true,
          },
        })
      : Promise.resolve([]),
    customersAheadOverride !== null
      ? Promise.resolve(customersAheadOverride)
      : resolvedSessionId
        ? prisma.token.count({
            where: {
              businessId,
              sessionId: resolvedSessionId,
              status: 'WAITING',
            },
          })
        : Promise.resolve(0),
  ]);

  const distinctServingStaff = new Set(
    activeTokens.map((t) => t.assignedStaffId).filter(Boolean),
  ).size;

  const activeCounters = Math.max(1, activeAssignments, distinctServingStaff);
  const avgDuration = durationInfo.effectiveAvgDurationMinutes;

  const servingRemainingMinutes = activeTokens.map((tok) => {
    const startedAt = tok.serviceStartedAt || tok.calledAt;
    if (!startedAt) return avgDuration;
    const elapsedMins = Math.max(0, (now.getTime() - startedAt.getTime()) / 60000);
    const remaining = avgDuration - elapsedMins;
    const overrunFallback = Math.max(1, Math.round(avgDuration * 0.25));
    return remaining >= 1 ? remaining : overrunFallback;
  });

  const approximateWaitMinutes = simulateParallelCounterWait({
    customersAhead: waitingCount,
    avgServiceMinutes: avgDuration,
    activeCounters,
    servingRemainingMinutes,
  });

  return {
    approximateWaitMinutes,
    isApproximate: true,
    sessionStatus,
    basis: {
      customersAhead: waitingCount,
      configuredDurationMinutes: queue.service.estimatedDuration,
      effectiveAvgDurationMinutes: avgDuration,
      historicalAvgDurationMinutes: durationInfo.historicalAvgDurationMinutes,
      historicalSampleCount: durationInfo.historicalSampleCount,
      activeCounters,
      currentlyServingCount: activeTokens.length,
    },
  };
}
