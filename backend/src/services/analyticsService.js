import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { getBusinessDate } from '../utils/dateUtils.js';
import { calculateSmartWait } from './waitEngineService.js';

function averageMinutes(values) {
  if (values.length === 0) return null;
  const avg = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Number(avg.toFixed(1));
}

/**
 * Generates tenant-scoped queue analytics over the requested window (1, 7, or 30 days).
 */
export async function getBusinessAnalytics(businessId, days = 7) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { id: true, timezone: true },
  });
  if (!business) {
    throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
  }

  const now = new Date();
  const { dateValue: todayDate } = getBusinessDate(business.timezone, now);
  const startDate = new Date(todayDate);
  startDate.setUTCDate(startDate.getUTCDate() - Math.max(0, days - 1));

  const [queues, tokens] = await Promise.all([
    prisma.queue.findMany({
      where: { businessId },
      orderBy: { createdAt: 'asc' },
      include: {
        service: {
          select: { id: true, name: true, tokenPrefix: true, estimatedDuration: true },
        },
      },
    }),
    prisma.token.findMany({
      where: {
        businessId,
        session: {
          sessionDate: {
            gte: startDate,
            lte: todayDate,
          },
        },
      },
      select: {
        id: true,
        status: true,
        isManual: true,
        joinedAt: true,
        calledAt: true,
        serviceStartedAt: true,
        completedAt: true,
        session: {
          select: {
            queueId: true,
            sessionDate: true,
          },
        },
      },
    }),
  ]);

  const statusCounts = {
    WAITING: 0,
    CALLED: 0,
    SERVING: 0,
    COMPLETED: 0,
    SKIPPED: 0,
    CANCELLED: 0,
    EXPIRED: 0,
    NO_SHOW: 0,
  };
  let manualCount = 0;
  let publicCount = 0;
  const waitDurations = [];
  const serviceDurations = [];

  const queueStatsMap = new Map();
  for (const q of queues) {
    queueStatsMap.set(q.id, {
      queueId: q.id,
      queueName: q.name,
      serviceName: q.service.name,
      tokenPrefix: q.service.tokenPrefix,
      configuredDuration: q.service.estimatedDuration,
      isActive: q.isActive,
      totalTokens: 0,
      completedCount: 0,
      waitDurations: [],
      serviceDurations: [],
    });
  }

  const dailyMap = new Map();
  for (let i = 0; i < days; i += 1) {
    const d = new Date(startDate);
    d.setUTCDate(startDate.getUTCDate() + i);
    const key = d.toISOString().slice(0, 10);
    dailyMap.set(key, { date: key, total: 0, completed: 0, cancelled: 0 });
  }

  for (const tok of tokens) {
    statusCounts[tok.status] = (statusCounts[tok.status] || 0) + 1;
    if (tok.isManual) manualCount += 1;
    else publicCount += 1;

    const waitEnd = tok.serviceStartedAt || tok.calledAt;
    let waitMins = null;
    if (waitEnd && tok.joinedAt) {
      const diff = (waitEnd.getTime() - tok.joinedAt.getTime()) / 60000;
      if (diff >= 0 && diff <= 720) {
        waitMins = diff;
        waitDurations.push(diff);
      }
    }

    let serviceMins = null;
    if (tok.status === 'COMPLETED' && tok.completedAt && tok.serviceStartedAt) {
      const diff = (tok.completedAt.getTime() - tok.serviceStartedAt.getTime()) / 60000;
      if (diff >= 0 && diff <= 480) {
        serviceMins = diff;
        serviceDurations.push(diff);
      }
    }

    const qStat = queueStatsMap.get(tok.session.queueId);
    if (qStat) {
      qStat.totalTokens += 1;
      if (tok.status === 'COMPLETED') qStat.completedCount += 1;
      if (waitMins !== null) qStat.waitDurations.push(waitMins);
      if (serviceMins !== null) qStat.serviceDurations.push(serviceMins);
    }

    const dayKey = tok.session.sessionDate.toISOString().slice(0, 10);
    const dayEntry = dailyMap.get(dayKey);
    if (dayEntry) {
      dayEntry.total += 1;
      if (tok.status === 'COMPLETED') dayEntry.completed += 1;
      if (['CANCELLED', 'NO_SHOW', 'EXPIRED'].includes(tok.status)) dayEntry.cancelled += 1;
    }
  }

  const queueBreakdown = await Promise.all(
    Array.from(queueStatsMap.values()).map(async (q) => {
      const liveWait = q.isActive
        ? await calculateSmartWait({ businessId, queueId: q.queueId, now })
        : null;

      return {
        queueId: q.queueId,
        queueName: q.queueName,
        serviceName: q.serviceName,
        tokenPrefix: q.tokenPrefix,
        configuredDuration: q.configuredDuration,
        totalTokens: q.totalTokens,
        completedCount: q.completedCount,
        avgWaitMinutes: averageMinutes(q.waitDurations),
        avgServiceMinutes: averageMinutes(q.serviceDurations),
        liveSmartWait: liveWait
          ? {
              approximateWaitMinutes: liveWait.approximateWaitMinutes,
              activeCounters: liveWait.basis.activeCounters,
              customersAhead: liveWait.basis.customersAhead,
            }
          : null,
      };
    }),
  );

  const totalTokens = tokens.length;
  const completionRate =
    totalTokens > 0 ? Number(((statusCounts.COMPLETED / totalTokens) * 100).toFixed(1)) : 0;

  return {
    windowDays: days,
    summary: {
      totalTokens,
      completedCount: statusCounts.COMPLETED,
      completionRate,
      manualCount,
      publicCount,
      avgWaitMinutes: averageMinutes(waitDurations),
      avgServiceMinutes: averageMinutes(serviceDurations),
      statusCounts,
    },
    queueBreakdown,
    dailyTrend: Array.from(dailyMap.values()),
  };
}

/**
 * Fetches tenant-scoped historical tokens for review & export.
 */
export async function getBusinessTokenHistory(
  businessId,
  { queueId = null, status = null, limit = 50 } = {},
) {
  const tokens = await prisma.token.findMany({
    where: {
      businessId,
      ...(status ? { status } : {}),
      ...(queueId ? { session: { queueId } } : {}),
    },
    orderBy: { joinedAt: 'desc' },
    take: limit,
    include: {
      session: {
        select: {
          sessionDate: true,
          queue: {
            select: {
              id: true,
              name: true,
              service: { select: { name: true } },
            },
          },
        },
      },
      assignedStaff: {
        select: {
          user: { select: { name: true } },
        },
      },
    },
  });

  return tokens.map((tok) => {
    const waitEnd = tok.serviceStartedAt || tok.calledAt;
    const waitMinutes =
      waitEnd && tok.joinedAt
        ? Math.max(0, Math.round((waitEnd.getTime() - tok.joinedAt.getTime()) / 60000))
        : null;
    const serviceMinutes =
      tok.completedAt && tok.serviceStartedAt
        ? Math.max(0, Math.round((tok.completedAt.getTime() - tok.serviceStartedAt.getTime()) / 60000))
        : null;

    return {
      id: tok.id,
      tokenCode: tok.tokenCode,
      customerName: tok.customerName,
      customerPhone: tok.customerPhone,
      status: tok.status,
      isManual: tok.isManual,
      queueId: tok.session.queue.id,
      queueName: tok.session.queue.name,
      serviceName: tok.session.queue.service.name,
      sessionDate: tok.session.sessionDate.toISOString().slice(0, 10),
      staffName: tok.assignedStaff?.user?.name ?? null,
      waitMinutes,
      serviceMinutes,
      joinedAt: tok.joinedAt,
      calledAt: tok.calledAt,
      serviceStartedAt: tok.serviceStartedAt,
      completedAt: tok.completedAt,
    };
  });
}
