import { z } from 'zod';
import {
  createQueue,
  getQueueSessionDetails,
  listQueues,
  updateQueue,
} from '../services/queueService.js';
import { updateQueueSessionStatus } from '../services/queueSessionService.js';
import { callNextToken } from '../services/queueControlService.js';
import {
  triggerCallAlert,
  triggerJoinAlert,
  triggerNextInLineAlert,
} from '../services/notificationService.js';
import { issueToken } from '../services/tokenService.js';
import {
  broadcastQueueStatusEvent,
  broadcastTokenLifecycleEvent,
} from '../sockets/queueEvents.js';
import { getRequestMeta } from '../utils/auditLog.js';
import {
  createQueueSchema,
  updateQueueSchema,
  updateQueueSessionStatusSchema,
} from '../validators/queueValidators.js';
import { issueTokenSchema } from '../validators/tokenValidators.js';

const uuidSchema = z.string().uuid('Invalid queue ID');

export async function list(req, res, next) {
  try {
    const queues = await listQueues(req.auth.businessId);
    return res.status(200).json({ queues });
  } catch (error) {
    return next(error);
  }
}

export async function create(req, res, next) {
  try {
    const input = createQueueSchema.parse(req.body);
    const meta = getRequestMeta(req);
    const queue = await createQueue(req.auth.businessId, req.auth.user.id, input, meta);
    return res.status(201).json({ queue });
  } catch (error) {
    return next(error);
  }
}

export async function update(req, res, next) {
  try {
    const queueId = uuidSchema.parse(req.params.queueId);
    const input = updateQueueSchema.parse(req.body);
    const meta = getRequestMeta(req);
    const queue = await updateQueue(
      req.auth.businessId,
      queueId,
      req.auth.user.id,
      input,
      meta,
    );
    return res.status(200).json({ queue });
  } catch (error) {
    return next(error);
  }
}

export async function getSession(req, res, next) {
  try {
    const queueId = uuidSchema.parse(req.params.queueId);
    const details = await getQueueSessionDetails(req.auth.businessId, queueId);
    return res.status(200).json(details);
  } catch (error) {
    return next(error);
  }
}

export async function updateSessionStatus(req, res, next) {
  try {
    const queueId = uuidSchema.parse(req.params.queueId);
    const { status } = updateQueueSessionStatusSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const session = await updateQueueSessionStatus({
      businessId: req.auth.businessId,
      queueId,
      status,
      actorUserId: req.auth.user.id,
      ipAddress,
      userAgent,
    });

    await broadcastQueueStatusEvent({
      businessId: req.auth.businessId,
      queueId,
      sessionStatus: session.status,
    });

    return res.status(200).json({ session });
  } catch (error) {
    return next(error);
  }
}

export async function issueQueueToken(req, res, next) {
  try {
    const queueId = uuidSchema.parse(req.params.queueId);
    const input = issueTokenSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const result = await issueToken({
      businessId: req.auth.businessId,
      queueId,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      notes: input.notes,
      isManual: true,
      actorUserId: req.auth.user.id,
      ipAddress,
      userAgent,
    });

    await broadcastTokenLifecycleEvent({
      businessId: req.auth.businessId,
      queueId,
      token: result.token,
      eventType: 'created',
    });

    void triggerJoinAlert({
      businessId: req.auth.businessId,
      tokenId: result.token.id,
    });

    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function callNext(req, res, next) {
  try {
    const queueId = uuidSchema.parse(req.params.queueId);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const result = await callNextToken({
      businessId: req.auth.businessId,
      queueId,
      actorUserId: req.auth.user.id,
      membershipId: req.auth.membershipId,
      ipAddress,
      userAgent,
    });

    await broadcastTokenLifecycleEvent({
      businessId: req.auth.businessId,
      queueId,
      token: result.token,
      eventType: 'called',
    });

    void triggerCallAlert({
      businessId: req.auth.businessId,
      tokenId: result.token.id,
    });
    void triggerNextInLineAlert({
      businessId: req.auth.businessId,
      sessionId: result.sessionId,
    });

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}
