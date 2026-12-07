import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';
import { generateRandomToken } from '../utils/crypto.js';
import { ACTIVE_TOKEN_STATUSES } from '../utils/tokenStateMachine.js';
import { ensureTodayQueueSessionTx } from './queueSessionService.js';

export function formatTokenCode(prefix, sequenceNumber) {
  return `${prefix.toUpperCase()}-${String(sequenceNumber).padStart(3, '0')}`;
}

/**
 * Concurrency-safe token generation using a PostgreSQL transaction and
 * row-level locking (SELECT ... FOR UPDATE) on queue_sessions.
 */
export async function issueToken({
  businessId,
  queueId,
  customerName,
  customerPhone = null,
  isManual = false,
  notes = null,
  actorUserId = null,
  ipAddress = null,
  userAgent = null,
  extraAuditMetadata = {},
  referenceDate = new Date(),
}) {
  return prisma.$transaction(async (tx) => {
    const business = await tx.business.findUnique({
      where: { id: businessId },
      select: {
        id: true,
        timezone: true,
        isActive: true,
        settings: {
          select: {
            allowWalkIns: true,
            allowPublicJoin: true,
            requirePhone: true,
            maxActiveTokensPerDevice: true,
          },
        },
      },
    });

    if (!business || !business.isActive) {
      throw new AppError('Business not found or inactive', 404, 'BUSINESS_NOT_FOUND');
    }

    if (isManual && business.settings && !business.settings.allowWalkIns) {
      throw new AppError(
        'Manual walk-in tokens are currently disabled for this business',
        403,
        'WALK_INS_DISABLED',
      );
    }

    if (!isManual && business.settings && !business.settings.allowPublicJoin) {
      throw new AppError(
        'Public queue joining is currently disabled for this business',
        403,
        'PUBLIC_JOIN_DISABLED',
      );
    }

    if (!isManual && business.settings?.requirePhone && !customerPhone) {
      throw new AppError(
        'A phone number is required to join this queue',
        400,
        'PHONE_REQUIRED',
      );
    }

    const queue = await tx.queue.findFirst({
      where: { id: queueId, businessId },
      include: {
        service: {
          select: {
            id: true,
            name: true,
            tokenPrefix: true,
            estimatedDuration: true,
            isActive: true,
          },
        },
      },
    });

    if (!queue) {
      throw new AppError('Queue not found', 404, 'QUEUE_NOT_FOUND');
    }

    if (!queue.isActive || !queue.service.isActive) {
      throw new AppError(
        'This queue or service is currently inactive',
        409,
        'QUEUE_INACTIVE',
      );
    }

    // 1. Ensure today's session exists and perform midnight auto-rollover if date changed
    const { session } = await ensureTodayQueueSessionTx(tx, {
      businessId,
      queueId,
      timezone: business.timezone,
      referenceDate,
    });

    // 2. Lock the queue_sessions row to prevent concurrent duplicate sequence numbers
    const lockedSessions = await tx.$queryRaw`
      SELECT id, status, last_sequence
      FROM queue_sessions
      WHERE id = ${session.id}::uuid AND business_id = ${businessId}::uuid
      FOR UPDATE
    `;

    const lockedSession = lockedSessions[0];
    if (!lockedSession) {
      throw new AppError('Queue session not found', 404, 'SESSION_NOT_FOUND');
    }

    if (lockedSession.status === 'PAUSED') {
      throw new AppError('This queue is currently paused', 409, 'QUEUE_PAUSED');
    }

    if (lockedSession.status === 'CLOSED') {
      throw new AppError('This queue is currently closed', 409, 'QUEUE_CLOSED');
    }

    // Atomic public anti-spam enforcement inside the FOR UPDATE locked transaction
    if (!isManual) {
      if (customerPhone) {
        const duplicatePhoneToken = await tx.token.findFirst({
          where: {
            businessId,
            sessionId: lockedSession.id,
            customerPhone,
            status: 'WAITING',
          },
          select: { id: true, tokenCode: true },
        });

        if (duplicatePhoneToken) {
          throw new AppError(
            `You already have an active waiting token (${duplicatePhoneToken.tokenCode}) in this queue`,
            409,
            'DUPLICATE_ACTIVE_TOKEN',
          );
        }
      }

      const maxPerDevice = business.settings?.maxActiveTokensPerDevice ?? 2;
      const deviceIdHash = extraAuditMetadata?.deviceIdHash;

      if (deviceIdHash && maxPerDevice > 0) {
        const recentDeviceLogs = await tx.auditLog.findMany({
          where: {
            businessId,
            action: 'TOKEN_ISSUED_PUBLIC',
            createdAt: { gte: session.createdAt },
            metadata: {
              path: ['deviceIdHash'],
              equals: deviceIdHash,
            },
          },
          select: { entityId: true },
        });
        const deviceTokenIds = recentDeviceLogs.map((r) => r.entityId).filter(Boolean);
        if (deviceTokenIds.length > 0) {
          const activeDeviceCount = await tx.token.count({
            where: {
              businessId,
              sessionId: lockedSession.id,
              id: { in: deviceTokenIds },
              status: { in: ACTIVE_TOKEN_STATUSES },
            },
          });
          if (activeDeviceCount >= maxPerDevice) {
            throw new AppError(
              `Maximum active tokens (${maxPerDevice}) reached for this device`,
              429,
              'DEVICE_TOKEN_LIMIT',
            );
          }
        }
      }

      // Secondary per-IP active-token cap to curb cookie-clearing automation
      if (ipAddress && maxPerDevice > 0) {
        const maxPerIp = Math.max(maxPerDevice * 3, 6);
        const recentIpLogs = await tx.auditLog.findMany({
          where: {
            businessId,
            action: 'TOKEN_ISSUED_PUBLIC',
            ipAddress,
            createdAt: { gte: session.createdAt },
          },
          select: { entityId: true },
        });
        const ipTokenIds = recentIpLogs.map((r) => r.entityId).filter(Boolean);
        if (ipTokenIds.length > 0) {
          const activeIpCount = await tx.token.count({
            where: {
              businessId,
              sessionId: lockedSession.id,
              id: { in: ipTokenIds },
              status: { in: ACTIVE_TOKEN_STATUSES },
            },
          });
          if (activeIpCount >= maxPerIp) {
            throw new AppError(
              'Too many active tokens from this network. Please wait until current tokens are served.',
              429,
              'IP_TOKEN_LIMIT',
            );
          }
        }
      }
    }

    if (queue.maxCapacity !== null) {
      const activeCount = await tx.token.count({
        where: {
          businessId,
          sessionId: lockedSession.id,
          status: { in: ACTIVE_TOKEN_STATUSES },
        },
      });
      if (activeCount >= queue.maxCapacity) {
        throw new AppError(
          'This queue has reached its maximum active capacity',
          409,
          'QUEUE_FULL',
        );
      }
    }

    const nextSequence = Number(lockedSession.last_sequence) + 1;
    const tokenCode = formatTokenCode(queue.service.tokenPrefix, nextSequence);
    const trackingToken = generateRandomToken(24);

    const updatedSession = await tx.queueSession.update({
      where: { id: lockedSession.id },
      data: { lastSequence: nextSequence },
    });

    const token = await tx.token.create({
      data: {
        businessId,
        sessionId: lockedSession.id,
        sequenceNumber: nextSequence,
        tokenCode,
        trackingToken,
        customerName,
        customerPhone,
        status: 'WAITING',
        isManual,
        notes,
        joinedAt: referenceDate,
      },
    });

    await tx.tokenEvent.create({
      data: {
        businessId,
        tokenId: token.id,
        previousStatus: null,
        newStatus: 'WAITING',
        changedBy: actorUserId,
        metadata: {
          isManual,
          tokenCode,
        },
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: isManual ? 'TOKEN_ISSUED_MANUAL' : 'TOKEN_ISSUED_PUBLIC',
      entityType: 'Token',
      entityId: token.id,
      ipAddress,
      userAgent,
      metadata: {
        queueId,
        sessionId: lockedSession.id,
        tokenCode,
        sequenceNumber: nextSequence,
        ...extraAuditMetadata,
      },
    });

    const aheadCount = await tx.token.count({
      where: {
        businessId,
        sessionId: lockedSession.id,
        status: 'WAITING',
        sequenceNumber: { lt: nextSequence },
      },
    });

    return {
      token,
      session: updatedSession,
      queue: {
        id: queue.id,
        name: queue.name,
        service: queue.service,
      },
      aheadCount,
    };
  });
}
