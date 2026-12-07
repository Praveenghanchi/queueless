import { prisma } from '../config/prisma.js';
import { calculateSmartWait } from '../services/waitEngineService.js';
import { getBusinessDate } from '../utils/dateUtils.js';
import { logger } from '../utils/logger.js';

let ioInstance = null;

export function setSocketServer(io) {
  ioInstance = io;
}

export function getSocketServer() {
  return ioInstance;
}

/**
 * Queries minimal, sanitized queue counts + Smart Wait Engine estimate
 * for broadcasting after DB commit.
 */
export async function getQueueBroadcastSnapshot(businessId, queueId) {
  const queue = await prisma.queue.findFirst({
    where: { id: queueId, businessId },
    include: {
      business: { select: { slug: true, timezone: true } },
      service: { select: { estimatedDuration: true } },
    },
  });

  if (!queue) return null;

  const { dateValue } = getBusinessDate(queue.business.timezone);
  const session = await prisma.queueSession.findUnique({
    where: {
      queueId_sessionDate: {
        queueId,
        sessionDate: dateValue,
      },
    },
    select: { id: true, status: true, lastSequence: true },
  });

  if (!session) return null;

  const [waitingCount, servingCount] = await Promise.all([
    prisma.token.count({
      where: { businessId, sessionId: session.id, status: 'WAITING' },
    }),
    prisma.token.count({
      where: { businessId, sessionId: session.id, status: { in: ['CALLED', 'SERVING'] } },
    }),
  ]);

  const waitEstimate = await calculateSmartWait({
    businessId,
    queueId,
    sessionId: session.id,
    customersAheadOverride: waitingCount,
  });

  return {
    businessId,
    businessSlug: queue.business.slug,
    queueId,
    sessionStatus: session.status,
    lastSequence: session.lastSequence,
    waitingCount,
    servingCount,
    approximateWaitMinutes: waitEstimate?.approximateWaitMinutes ?? 0,
    waitBasis: waitEstimate?.basis ?? null,
  };
}

function emitToRooms(rooms, eventName, payload) {
  if (!ioInstance) return;
  for (const room of rooms) {
    if (room) {
      ioInstance.to(room).emit(eventName, payload);
    }
  }
}

/**
 * Emits sanitized real-time events after a token creation or transition commits.
 * Never includes customerPhone or sensitive fields in broadcasts.
 */
export async function broadcastTokenLifecycleEvent({
  businessId,
  queueId,
  token,
  eventType, // 'created' | 'called' | 'completed' | 'updated'
}) {
  if (!ioInstance) return;

  try {
    const snapshot = await getQueueBroadcastSnapshot(businessId, queueId);
    if (!snapshot) return;

    const safeToken = {
      id: token.id,
      tokenCode: token.tokenCode,
      status: token.status,
      calledAt: token.calledAt ?? null,
    };

    const staffRooms = [
      `business:${businessId}`,
      `queue:staff:${businessId}:${queueId}`,
    ];
    const publicRooms = [
      `display:${queueId}`,
      `public:business:${snapshot.businessSlug}`,
    ];
    const tokenRoom = token.trackingToken ? [`token:${token.trackingToken}`] : [];
    const allRooms = [...staffRooms, ...publicRooms, ...tokenRoom];

    if (eventType === 'created') {
      emitToRooms(allRooms, 'token:created', {
        queueId,
        token: safeToken,
        waitingCount: snapshot.waitingCount,
      });
    } else if (eventType === 'called') {
      emitToRooms(allRooms, 'token:called', {
        queueId,
        token: safeToken,
        waitingCount: snapshot.waitingCount,
      });
    } else if (eventType === 'completed') {
      emitToRooms(allRooms, 'token:completed', {
        queueId,
        token: safeToken,
        waitingCount: snapshot.waitingCount,
      });
    }

    emitToRooms(allRooms, 'wait:updated', {
      queueId,
      waitingCount: snapshot.waitingCount,
      servingCount: snapshot.servingCount,
      approximateWaitMinutes: snapshot.approximateWaitMinutes,
    });

    emitToRooms(allRooms, 'queue:updated', {
      queueId,
      sessionStatus: snapshot.sessionStatus,
      waitingCount: snapshot.waitingCount,
      servingCount: snapshot.servingCount,
      lastSequence: snapshot.lastSequence,
      token: safeToken,
    });
  } catch (error) {
    logger.warn('Failed to broadcast token lifecycle socket event', {
      message: error.message,
      queueId,
    });
  }
}

/**
 * Emits real-time events when a queue session transitions between OPEN, PAUSED, and CLOSED.
 */
export async function broadcastQueueStatusEvent({ businessId, queueId, sessionStatus }) {
  if (!ioInstance) return;

  try {
    const snapshot = await getQueueBroadcastSnapshot(businessId, queueId);
    if (!snapshot) return;

    const allRooms = [
      `business:${businessId}`,
      `queue:staff:${businessId}:${queueId}`,
      `display:${queueId}`,
      `public:business:${snapshot.businessSlug}`,
    ];

    const payload = {
      queueId,
      sessionStatus,
      waitingCount: snapshot.waitingCount,
      servingCount: snapshot.servingCount,
      approximateWaitMinutes: snapshot.approximateWaitMinutes,
    };

    if (sessionStatus === 'PAUSED') {
      emitToRooms(allRooms, 'queue:paused', payload);
    } else if (sessionStatus === 'OPEN') {
      emitToRooms(allRooms, 'queue:resumed', payload);
    }

    emitToRooms(allRooms, 'wait:updated', payload);
    emitToRooms(allRooms, 'queue:updated', payload);
  } catch (error) {
    logger.warn('Failed to broadcast queue status socket event', {
      message: error.message,
      queueId,
    });
  }
}

/**
 * Recalculates and broadcasts updated approximate wait times when staff/counters change.
 */
export async function broadcastWaitRecalculated(businessId, queueIds = []) {
  if (!ioInstance || queueIds.length === 0) return;

  const uniqueQueueIds = [...new Set(queueIds.filter(Boolean))];
  for (const queueId of uniqueQueueIds) {
    try {
      const snapshot = await getQueueBroadcastSnapshot(businessId, queueId);
      if (!snapshot) continue;

      const allRooms = [
        `business:${businessId}`,
        `queue:staff:${businessId}:${queueId}`,
        `display:${queueId}`,
        `public:business:${snapshot.businessSlug}`,
      ];

      emitToRooms(allRooms, 'wait:updated', {
        queueId,
        waitingCount: snapshot.waitingCount,
        servingCount: snapshot.servingCount,
        approximateWaitMinutes: snapshot.approximateWaitMinutes,
        waitBasis: snapshot.waitBasis,
      });

      emitToRooms(allRooms, 'queue:updated', {
        queueId,
        sessionStatus: snapshot.sessionStatus,
        waitingCount: snapshot.waitingCount,
        servingCount: snapshot.servingCount,
        lastSequence: snapshot.lastSequence,
      });
    } catch (error) {
      logger.warn('Failed to broadcast wait recalculation event', {
        message: error.message,
        queueId,
      });
    }
  }
}
