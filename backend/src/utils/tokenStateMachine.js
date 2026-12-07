import { AppError } from '../middleware/errorHandler.js';

/**
 * Canonical allowed token status transitions.
 * Lifecycle: WAITING -> CALLED -> SERVING -> COMPLETED
 * plus SKIPPED, CANCELLED, EXPIRED, NO_SHOW.
 */
export const ALLOWED_TOKEN_TRANSITIONS = Object.freeze({
  WAITING: new Set(['CALLED', 'SERVING', 'SKIPPED', 'CANCELLED', 'EXPIRED']),
  CALLED: new Set(['SERVING', 'CALLED', 'SKIPPED', 'NO_SHOW', 'CANCELLED', 'EXPIRED']),
  SERVING: new Set(['COMPLETED', 'WAITING', 'CANCELLED']),
  SKIPPED: new Set(['WAITING', 'CALLED', 'EXPIRED', 'CANCELLED']),
  COMPLETED: new Set([]),
  CANCELLED: new Set([]),
  EXPIRED: new Set([]),
  NO_SHOW: new Set(['WAITING', 'CALLED']),
});

export const ACTIVE_TOKEN_STATUSES = Object.freeze(['WAITING', 'CALLED', 'SERVING']);

/**
 * Validates a token status transition and throws a 409 error if invalid.
 * @param {string} currentStatus
 * @param {string} nextStatus
 */
export function assertValidTokenTransition(currentStatus, nextStatus) {
  const allowed = ALLOWED_TOKEN_TRANSITIONS[currentStatus];
  if (!allowed || !allowed.has(nextStatus)) {
    throw new AppError(
      `Invalid token status transition from ${currentStatus} to ${nextStatus}`,
      409,
      'INVALID_TOKEN_TRANSITION',
    );
  }
}
