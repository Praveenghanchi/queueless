import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';
import { assertValidTokenTransition } from '../utils/tokenStateMachine.js';
import { ensureTodayQueueSession, ensureTodayQueueSessionTx } from './queueSessionService.js';
import { issueToken } from './tokenService.js';
import { calculateSmartWait } from './waitEngineService.js';

export function normalizePhoneNumber(phone) {
  if (!phone) return null;
  const trimmed = phone.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return null;
  return hasPlus ? `+${digits}` : digits;
}

/**
 * Fetches public business profile and active queues for /b/:slug.
 * Never leaks customer phone numbers or internal tenant secrets.
 */
export async function getPublicBusinessBySlug(slug) {
  const business = await prisma.business.findUnique({
    where: { slug: slug.toLowerCase() },
    include: {
      settings: true,
    },
  });

  if (!business || !business.isActive) {
    throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
  }

  const queues = await prisma.$transaction(async (tx) => {
    const activeQueues = await tx.queue.findMany({
      where: {
        businessId: business.id,
        isActive: true,
        service: { isActive: true },
      },
      orderBy: { createdAt: 'asc' },
      include: {
        service: {
          select: {
            id: true,
            name: true,
            description: true,
            tokenPrefix: true,
            estimatedDuration: true,
          },
        },
      },
    });

    const results = [];
    for (const queue of activeQueues) {
      const { session } = await ensureTodayQueueSessionTx(tx, {
        businessId: business.id,
        queueId: queue.id,
        timezone: business.timezone,
      });

      const waitingCount = await tx.token.count({
        where: {
          businessId: business.id,
          sessionId: session.id,
          status: 'WAITING',
        },
      });

      results.push({
        id: queue.id,
        name: queue.name,
        maxCapacity: queue.maxCapacity,
        service: queue.service,
        sessionId: session.id,
        sessionStatus: session.status,
        waitingCount,
      });
    }

    return results;
  });

  const enrichedQueues = await Promise.all(
    queues.map(async (q) => {
      const waitEstimate = await calculateSmartWait({
        businessId: business.id,
        queueId: q.id,
        sessionId: q.sessionId,
        customersAheadOverride: q.waitingCount,
      });
      const { sessionId: _sessionId, ...publicQueue } = q;
      return {
        ...publicQueue,
        approximateWaitMinutes: waitEstimate?.approximateWaitMinutes ?? 0,
        waitBasis: waitEstimate?.basis ?? null,
      };
    }),
  );

  return {
    business: {
      name: business.name,
      slug: business.slug,
      category: business.category,
      address: business.address,
      timezone: business.timezone,
      allowPublicJoin: business.settings?.allowPublicJoin ?? true,
      requirePhone: business.settings?.requirePhone ?? false,
    },
    queues: enrichedQueues,
  };
}

/**
 * Public QR / link join flow with anti-spam protections:
 * - Strict per-IP rate limiting (applied on route)
 * - Duplicate active WAITING token block per phone number in session
 * - Lightweight device cookie active token limit
 */
export async function joinPublicQueue({
  slug,
  queueId,
  customerName,
  customerPhone,
  notes,
  deviceIdHash,
  ipAddress,
  userAgent,
}) {
  const business = await prisma.business.findUnique({
    where: { slug: slug.toLowerCase() },
    include: { settings: true },
  });

  if (!business || !business.isActive) {
    throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
  }

  if (business.settings && !business.settings.allowPublicJoin) {
    throw new AppError(
      'Public queue joining is currently disabled for this business',
      403,
      'PUBLIC_JOIN_DISABLED',
    );
  }

  const normalizedPhone = normalizePhoneNumber(customerPhone);

  const result = await issueToken({
    businessId: business.id,
    queueId,
    customerName,
    customerPhone: normalizedPhone,
    isManual: false,
    notes,
    actorUserId: null,
    ipAddress,
    userAgent,
    extraAuditMetadata: deviceIdHash ? { deviceIdHash } : {},
  });

  const waitEstimate = await calculateSmartWait({
    businessId: business.id,
    queueId,
    sessionId: result.session.id,
    customersAheadOverride: result.aheadCount,
  });

  return {
    token: {
      id: result.token.id,
      tokenCode: result.token.tokenCode,
      trackingToken: result.token.trackingToken,
      customerName: result.token.customerName,
      status: result.token.status,
      joinedAt: result.token.joinedAt,
    },
    business: {
      id: business.id,
      name: business.name,
      slug: business.slug,
      category: business.category,
    },
    queue: result.queue,
    positionAhead: result.aheadCount,
    approximateWaitMinutes: waitEstimate?.approximateWaitMinutes ?? 0,
    waitBasis: waitEstimate?.basis ?? null,
  };
}

/**
 * Fetches live public tracking details by cryptographically random trackingToken.
 */
export async function getPublicTokenTracking(trackingToken) {
  const initialToken = await prisma.token.findUnique({
    where: { trackingToken },
    include: {
      session: {
        include: {
          queue: {
            include: {
              service: {
                select: {
                  id: true,
                  name: true,
                  tokenPrefix: true,
                  estimatedDuration: true,
                },
              },
            },
          },
        },
      },
      business: {
        select: {
          id: true,
          name: true,
          slug: true,
          category: true,
          address: true,
          timezone: true,
        },
      },
    },
  });

  if (!initialToken) {
    throw new AppError('Token not found', 404, 'TOKEN_NOT_FOUND');
  }

  // Trigger midnight rollover check if the queue date has changed
  const { session: todaySession } = await ensureTodayQueueSession({
    businessId: initialToken.businessId,
    queueId: initialToken.session.queueId,
  });

  const token = await prisma.token.findUnique({
    where: { id: initialToken.id },
  });

  const [positionAhead, nowServingRows, currentSession] = await Promise.all([
    token.status === 'WAITING'
      ? prisma.token.count({
          where: {
            businessId: initialToken.businessId,
            sessionId: initialToken.sessionId,
            status: 'WAITING',
            sequenceNumber: { lt: token.sequenceNumber },
          },
        })
      : Promise.resolve(0),
    prisma.token.findMany({
      where: {
        businessId: initialToken.businessId,
        sessionId: initialToken.sessionId,
        status: { in: ['SERVING', 'CALLED'] },
      },
      orderBy: [{ calledAt: 'desc' }, { sequenceNumber: 'asc' }],
      select: {
        id: true,
        tokenCode: true,
        status: true,
        calledAt: true,
      },
    }),
    prisma.queueSession.findUnique({
      where: { id: initialToken.sessionId },
      select: { status: true },
    }),
  ]);

  const waitEstimate =
    token.status === 'WAITING'
      ? await calculateSmartWait({
          businessId: initialToken.businessId,
          queueId: initialToken.session.queueId,
          sessionId: initialToken.sessionId,
          customersAheadOverride: positionAhead,
        })
      : null;

  return {
    token: {
      id: token.id,
      tokenCode: token.tokenCode,
      trackingToken: token.trackingToken,
      customerName: token.customerName,
      status: token.status,
      joinedAt: token.joinedAt,
      calledAt: token.calledAt,
      serviceStartedAt: token.serviceStartedAt,
      completedAt: token.completedAt,
    },
    business: initialToken.business,
    queue: {
      id: initialToken.session.queue.id,
      name: initialToken.session.queue.name,
      service: initialToken.session.queue.service,
    },
    sessionStatus: currentSession?.status ?? todaySession.status,
    positionAhead,
    approximateWaitMinutes: waitEstimate?.approximateWaitMinutes ?? 0,
    waitBasis: waitEstimate?.basis ?? null,
    nowServing: nowServingRows,
  };
}

/**
 * Allows a customer to cancel their active token via trackingToken.
 */
export async function cancelPublicToken(trackingToken, { ipAddress, userAgent }) {
  return prisma.$transaction(async (tx) => {
    const lockedTokens = await tx.$queryRaw`
      SELECT t.id, t.business_id, t.session_id, t.status, t.token_code, qs.queue_id
      FROM tokens t
      JOIN queue_sessions qs ON qs.id = t.session_id
      WHERE t.tracking_token = ${trackingToken}
      FOR UPDATE OF t
    `;

    const locked = lockedTokens[0];
    if (!locked) {
      throw new AppError('Token not found', 404, 'TOKEN_NOT_FOUND');
    }

    if (!['WAITING', 'CALLED'].includes(locked.status)) {
      throw new AppError(
        `Cannot cancel a token that is already ${locked.status}`,
        409,
        'TOKEN_CANNOT_BE_CANCELLED',
      );
    }

    assertValidTokenTransition(locked.status, 'CANCELLED');

    const updated = await tx.token.update({
      where: { id: locked.id },
      data: { status: 'CANCELLED' },
      select: {
        id: true,
        tokenCode: true,
        trackingToken: true,
        status: true,
      },
    });

    await tx.tokenEvent.create({
      data: {
        businessId: locked.business_id,
        tokenId: locked.id,
        previousStatus: locked.status,
        newStatus: 'CANCELLED',
        changedBy: null,
        metadata: { cancelledBy: 'CUSTOMER' },
      },
    });

    await recordAuditLog(tx, {
      businessId: locked.business_id,
      actorUserId: null,
      action: 'TOKEN_CANCELLED_BY_CUSTOMER',
      entityType: 'Token',
      entityId: locked.id,
      ipAddress,
      userAgent,
      metadata: { tokenCode: locked.token_code, previousStatus: locked.status },
    });

    return {
      token: updated,
      businessId: locked.business_id,
      queueId: locked.queue_id,
      sessionId: locked.session_id,
    };
  });
}

/**
 * Public read-only Waiting Area TV Display payload (/display/:queueId).
 * Strictly omits customer phone numbers and personal notes.
 */
export async function getPublicDisplayData(queueId) {
  const queue = await prisma.queue.findFirst({
    where: { id: queueId, isActive: true },
    include: {
      service: {
        select: {
          id: true,
          name: true,
          tokenPrefix: true,
          estimatedDuration: true,
        },
      },
      business: {
        select: {
          id: true,
          name: true,
          slug: true,
          category: true,
          timezone: true,
          isActive: true,
          settings: {
            select: {
              tvChimeEnabled: true,
              displayTheme: true,
            },
          },
        },
      },
    },
  });

  if (!queue || !queue.business.isActive) {
    throw new AppError('Display queue not found', 404, 'QUEUE_NOT_FOUND');
  }

  const { session } = await ensureTodayQueueSession({
    businessId: queue.businessId,
    queueId: queue.id,
  });

  const [nowServing, upNext, waitingCount] = await Promise.all([
    prisma.token.findMany({
      where: {
        businessId: queue.businessId,
        sessionId: session.id,
        status: { in: ['SERVING', 'CALLED'] },
      },
      orderBy: [{ calledAt: 'desc' }, { sequenceNumber: 'asc' }],
      select: {
        id: true,
        tokenCode: true,
        status: true,
        calledAt: true,
      },
    }),
    prisma.token.findMany({
      where: {
        businessId: queue.businessId,
        sessionId: session.id,
        status: 'WAITING',
      },
      orderBy: { sequenceNumber: 'asc' },
      take: 8,
      select: {
        id: true,
        tokenCode: true,
        sequenceNumber: true,
      },
    }),
    prisma.token.count({
      where: {
        businessId: queue.businessId,
        sessionId: session.id,
        status: 'WAITING',
      },
    }),
  ]);

  return {
    business: {
      name: queue.business.name,
      slug: queue.business.slug,
      category: queue.business.category,
      timezone: queue.business.timezone,
    },
    queue: {
      id: queue.id,
      name: queue.name,
      service: queue.service,
    },
    displaySettings: {
      tvChimeEnabled: queue.business.settings?.tvChimeEnabled ?? true,
      displayTheme: queue.business.settings?.displayTheme ?? 'dark',
    },
    sessionStatus: session.status,
    nowServing,
    upNext,
    waitingCount,
    serverTime: new Date().toISOString(),
  };
}
