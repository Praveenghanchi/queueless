import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';
import { getBusinessDate } from '../utils/dateUtils.js';

/**
 * Ensures today's queue session exists inside an active transaction, performing
 * Midnight Auto-Rollover if any previous OPEN/PAUSED sessions remain from earlier dates.
 * Acquires a row-level lock (FOR UPDATE) on the parent queue row to serialize rollover.
 */
export async function ensureTodayQueueSessionTx(
  tx,
  { businessId, queueId, timezone = 'UTC', referenceDate = new Date() },
) {
  const lockedQueues = await tx.$queryRaw`
    SELECT id, business_id, service_id, max_capacity, is_active
    FROM queues
    WHERE id = ${queueId}::uuid AND business_id = ${businessId}::uuid
    FOR UPDATE
  `;

  if (!lockedQueues || lockedQueues.length === 0) {
    throw new AppError('Queue not found', 404, 'QUEUE_NOT_FOUND');
  }

  const queueRow = lockedQueues[0];
  const { dateValue: todayDate, dateString } = getBusinessDate(timezone, referenceDate);

  // Find stale OPEN or PAUSED sessions from previous calendar dates
  const staleSessions = await tx.queueSession.findMany({
    where: {
      businessId,
      queueId,
      sessionDate: { lt: todayDate },
      status: { in: ['OPEN', 'PAUSED'] },
    },
    select: { id: true, sessionDate: true, status: true },
  });

  let expiredTokenCount = 0;

  for (const stale of staleSessions) {
    const waitingTokens = await tx.token.findMany({
      where: {
        businessId,
        sessionId: stale.id,
        status: 'WAITING',
      },
      select: { id: true },
    });

    if (waitingTokens.length > 0) {
      const tokenIds = waitingTokens.map((t) => t.id);

      await tx.token.updateMany({
        where: {
          id: { in: tokenIds },
          businessId,
          status: 'WAITING',
        },
        data: { status: 'EXPIRED' },
      });

      await tx.tokenEvent.createMany({
        data: tokenIds.map((tokenId) => ({
          businessId,
          tokenId,
          previousStatus: 'WAITING',
          newStatus: 'EXPIRED',
          changedBy: null,
          metadata: { reason: 'MIDNIGHT_AUTO_ROLLOVER', rolledOverToDate: dateString },
        })),
      });

      expiredTokenCount += tokenIds.length;
    }

    await tx.queueSession.update({
      where: { id: stale.id },
      data: {
        status: 'CLOSED',
        closedAt: referenceDate,
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId: null,
      action: 'QUEUE_SESSION_AUTO_ROLLED_OVER',
      entityType: 'QueueSession',
      entityId: stale.id,
      metadata: {
        queueId,
        previousDate: stale.sessionDate.toISOString().slice(0, 10),
        newDate: dateString,
        expiredTokens: waitingTokens.length,
      },
    });
  }

  let todaySession = await tx.queueSession.findUnique({
    where: {
      queueId_sessionDate: {
        queueId,
        sessionDate: todayDate,
      },
    },
  });

  if (!todaySession) {
    todaySession = await tx.queueSession.create({
      data: {
        businessId,
        queueId,
        sessionDate: todayDate,
        status: queueRow.is_active ? 'OPEN' : 'CLOSED',
        lastSequence: 0,
        closedAt: queueRow.is_active ? null : referenceDate,
      },
    });
  }

  return {
    session: todaySession,
    queueRow,
    rolledOverSessionsCount: staleSessions.length,
    expiredTokenCount,
  };
}

/**
 * Ensures today's queue session exists (triggering midnight rollover if needed).
 */
export async function ensureTodayQueueSession({ businessId, queueId, referenceDate = new Date() }) {
  return prisma.$transaction(async (tx) => {
    const business = await tx.business.findUnique({
      where: { id: businessId },
      select: { timezone: true },
    });
    if (!business) {
      throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
    }

    return ensureTodayQueueSessionTx(tx, {
      businessId,
      queueId,
      timezone: business.timezone,
      referenceDate,
    });
  });
}

/**
 * Opens, pauses, or closes today's queue session for a tenant queue.
 */
export async function updateQueueSessionStatus({
  businessId,
  queueId,
  status,
  actorUserId,
  ipAddress,
  userAgent,
}) {
  return prisma.$transaction(async (tx) => {
    const business = await tx.business.findUnique({
      where: { id: businessId },
      select: { timezone: true },
    });
    if (!business) {
      throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
    }

    const { session } = await ensureTodayQueueSessionTx(tx, {
      businessId,
      queueId,
      timezone: business.timezone,
    });

    const lockedSessions = await tx.$queryRaw`
      SELECT id, status
      FROM queue_sessions
      WHERE id = ${session.id}::uuid AND business_id = ${businessId}::uuid
      FOR UPDATE
    `;

    const currentStatus = lockedSessions[0]?.status;
    if (!currentStatus) {
      throw new AppError('Queue session not found', 404, 'SESSION_NOT_FOUND');
    }

    const updated = await tx.queueSession.update({
      where: { id: session.id },
      data: {
        status,
        closedAt: status === 'CLOSED' ? new Date() : null,
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'QUEUE_SESSION_STATUS_UPDATED',
      entityType: 'QueueSession',
      entityId: updated.id,
      ipAddress,
      userAgent,
      metadata: {
        queueId,
        previousStatus: currentStatus,
        newStatus: status,
      },
    });

    return updated;
  });
}
