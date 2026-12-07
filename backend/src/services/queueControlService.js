import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';
import { assertValidTokenTransition } from '../utils/tokenStateMachine.js';
import { ensureTodayQueueSessionTx } from './queueSessionService.js';

const ACTION_TARGET_STATUS = Object.freeze({
  recall: 'CALLED',
  start: 'SERVING',
  complete: 'COMPLETED',
  skip: 'SKIPPED',
  'no-show': 'NO_SHOW',
  cancel: 'CANCELLED',
  requeue: 'WAITING',
});

const ACTION_AUDIT_NAME = Object.freeze({
  recall: 'TOKEN_RECALLED',
  start: 'TOKEN_STARTED',
  complete: 'TOKEN_COMPLETED',
  skip: 'TOKEN_SKIPPED',
  'no-show': 'TOKEN_NO_SHOW',
  cancel: 'TOKEN_CANCELLED_BY_STAFF',
  requeue: 'TOKEN_REQUEUED',
});

/**
 * Concurrency-safe "Call Next" operation.
 * Uses FOR UPDATE SKIP LOCKED so concurrent staff calls never double-call the same token.
 */
export async function callNextToken({
  businessId,
  queueId,
  actorUserId,
  membershipId,
  ipAddress = null,
  userAgent = null,
}) {
  return prisma.$transaction(async (tx) => {
    const business = await tx.business.findUnique({
      where: { id: businessId },
      select: { timezone: true, isActive: true },
    });
    if (!business || !business.isActive) {
      throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
    }

    const { session } = await ensureTodayQueueSessionTx(tx, {
      businessId,
      queueId,
      timezone: business.timezone,
    });

    if (session.status === 'PAUSED') {
      throw new AppError(
        'Queue is currently paused. Resume the queue before calling the next customer.',
        409,
        'QUEUE_PAUSED',
      );
    }

    if (session.status === 'CLOSED') {
      throw new AppError(
        'Queue session is closed for today.',
        409,
        'QUEUE_CLOSED',
      );
    }

    const lockedNext = await tx.$queryRaw`
      SELECT id, status, sequence_number, token_code
      FROM tokens
      WHERE session_id = ${session.id}::uuid
        AND business_id = ${businessId}::uuid
        AND status = 'WAITING'
      ORDER BY sequence_number ASC
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    `;

    const nextRow = lockedNext[0];
    if (!nextRow) {
      throw new AppError('No waiting customers in this queue', 404, 'NO_WAITING_TOKENS');
    }

    assertValidTokenTransition(nextRow.status, 'CALLED');

    const now = new Date();
    const updatedToken = await tx.token.update({
      where: { id: nextRow.id },
      data: {
        status: 'CALLED',
        calledAt: now,
        assignedStaffId: membershipId ?? null,
      },
      include: {
        assignedStaff: {
          include: {
            user: { select: { id: true, name: true } },
          },
        },
      },
    });

    await tx.tokenEvent.create({
      data: {
        businessId,
        tokenId: updatedToken.id,
        previousStatus: nextRow.status,
        newStatus: 'CALLED',
        changedBy: actorUserId,
        metadata: { action: 'CALL_NEXT', queueId },
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'TOKEN_CALLED',
      entityType: 'Token',
      entityId: updatedToken.id,
      ipAddress,
      userAgent,
      metadata: {
        queueId,
        sessionId: session.id,
        tokenCode: updatedToken.tokenCode,
      },
    });

    return {
      token: updatedToken,
      queueId,
      sessionId: session.id,
    };
  });
}

/**
 * Transitions a specific tenant token through validated lifecycle actions:
 * recall, start, complete, skip, no-show, cancel, requeue.
 */
export async function transitionToken({
  businessId,
  tokenId,
  action,
  actorUserId,
  membershipId,
  ipAddress = null,
  userAgent = null,
}) {
  const targetStatus = ACTION_TARGET_STATUS[action];
  if (!targetStatus) {
    throw new AppError(`Unsupported token action: ${action}`, 400, 'INVALID_ACTION');
  }

  return prisma.$transaction(async (tx) => {
    const lockedTokens = await tx.$queryRaw`
      SELECT t.id, t.business_id, t.session_id, t.status, t.token_code, t.called_at, t.service_started_at, qs.queue_id
      FROM tokens t
      JOIN queue_sessions qs ON qs.id = t.session_id
      WHERE t.id = ${tokenId}::uuid AND t.business_id = ${businessId}::uuid
      FOR UPDATE OF t
    `;

    const locked = lockedTokens[0];
    if (!locked) {
      throw new AppError('Token not found', 404, 'TOKEN_NOT_FOUND');
    }

    assertValidTokenTransition(locked.status, targetStatus);

    const now = new Date();
    const updateData = {
      status: targetStatus,
    };

    if (action === 'recall') {
      updateData.calledAt = now;
      if (membershipId) {
        updateData.assignedStaffId = membershipId;
      }
    } else if (action === 'start') {
      updateData.calledAt = locked.called_at ?? now;
      updateData.serviceStartedAt = now;
      if (membershipId) {
        updateData.assignedStaffId = membershipId;
      }
    } else if (action === 'complete') {
      updateData.serviceStartedAt = locked.service_started_at ?? now;
      updateData.completedAt = now;
    } else if (action === 'requeue') {
      updateData.assignedStaffId = null;
    }

    const updatedToken = await tx.token.update({
      where: { id: locked.id },
      data: updateData,
      include: {
        assignedStaff: {
          include: {
            user: { select: { id: true, name: true } },
          },
        },
      },
    });

    await tx.tokenEvent.create({
      data: {
        businessId,
        tokenId: updatedToken.id,
        previousStatus: locked.status,
        newStatus: targetStatus,
        changedBy: actorUserId,
        metadata: { action: action.toUpperCase(), queueId: locked.queue_id },
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: ACTION_AUDIT_NAME[action],
      entityType: 'Token',
      entityId: updatedToken.id,
      ipAddress,
      userAgent,
      metadata: {
        queueId: locked.queue_id,
        sessionId: locked.session_id,
        tokenCode: locked.token_code,
        previousStatus: locked.status,
        newStatus: targetStatus,
      },
    });

    return {
      token: updatedToken,
      queueId: locked.queue_id,
      sessionId: locked.session_id,
    };
  });
}
