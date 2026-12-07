import { z } from 'zod';
import {
  triggerCallAlert,
  triggerNextInLineAlert,
} from '../services/notificationService.js';
import { transitionToken } from '../services/queueControlService.js';
import { broadcastTokenLifecycleEvent } from '../sockets/queueEvents.js';
import { getRequestMeta } from '../utils/auditLog.js';

const uuidSchema = z.string().uuid('Invalid token ID');

function makeTransitionHandler(action, eventType = 'updated') {
  return async (req, res, next) => {
    try {
      const tokenId = uuidSchema.parse(req.params.tokenId);
      const { ipAddress, userAgent } = getRequestMeta(req);

      const result = await transitionToken({
        businessId: req.auth.businessId,
        tokenId,
        action,
        actorUserId: req.auth.user.id,
        membershipId: req.auth.membershipId,
        ipAddress,
        userAgent,
      });

      await broadcastTokenLifecycleEvent({
        businessId: req.auth.businessId,
        queueId: result.queueId,
        token: result.token,
        eventType,
      });

      if (action === 'recall') {
        void triggerCallAlert({
          businessId: req.auth.businessId,
          tokenId: result.token.id,
        });
      }

      if (['complete', 'skip', 'no-show', 'cancel'].includes(action)) {
        void triggerNextInLineAlert({
          businessId: req.auth.businessId,
          sessionId: result.sessionId,
        });
      }

      return res.status(200).json(result);
    } catch (error) {
      return next(error);
    }
  };
}

export const recallToken = makeTransitionHandler('recall', 'called');
export const startToken = makeTransitionHandler('start', 'updated');
export const completeToken = makeTransitionHandler('complete', 'completed');
export const skipToken = makeTransitionHandler('skip', 'updated');
export const noShowToken = makeTransitionHandler('no-show', 'updated');
export const cancelStaffToken = makeTransitionHandler('cancel', 'updated');
export const requeueToken = makeTransitionHandler('requeue', 'updated');
