import { z } from 'zod';
import { env } from '../config/env.js';
import {
  cancelPublicToken,
  getPublicBusinessBySlug,
  getPublicDisplayData,
  getPublicTokenTracking,
  joinPublicQueue,
} from '../services/publicService.js';
import {
  triggerJoinAlert,
  triggerNextInLineAlert,
} from '../services/notificationService.js';
import { broadcastTokenLifecycleEvent } from '../sockets/queueEvents.js';
import { getRequestMeta } from '../utils/auditLog.js';
import { generateRandomToken, hashSessionToken } from '../utils/crypto.js';
import { publicJoinSchema } from '../validators/publicValidators.js';

const uuidSchema = z.string().uuid('Invalid queue ID');
const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9-]+$/, 'Invalid business slug');
const trackingTokenSchema = z
  .string()
  .trim()
  .min(16)
  .max(128)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid tracking token');

function ensureDeviceCookie(req, res) {
  let rawDeviceId = req.cookies?.[env.DEVICE_COOKIE_NAME];
  if (!rawDeviceId || typeof rawDeviceId !== 'string' || rawDeviceId.length < 16) {
    rawDeviceId = generateRandomToken(16);
    res.cookie(env.DEVICE_COOKIE_NAME, rawDeviceId, {
      httpOnly: true,
      secure: env.NODE_ENV === 'production' || env.COOKIE_SECURE,
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000,
      path: '/',
    });
  }
  return hashSessionToken(rawDeviceId);
}

export async function getBusinessPage(req, res, next) {
  try {
    const slug = slugSchema.parse(req.params.slug);
    const data = await getPublicBusinessBySlug(slug);
    return res.status(200).json(data);
  } catch (error) {
    return next(error);
  }
}

export async function joinQueue(req, res, next) {
  try {
    const slug = slugSchema.parse(req.params.slug);
    const queueId = uuidSchema.parse(req.params.queueId);
    const input = publicJoinSchema.parse(req.body);
    const deviceIdHash = ensureDeviceCookie(req, res);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const data = await joinPublicQueue({
      slug,
      queueId,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      notes: input.notes,
      deviceIdHash,
      ipAddress,
      userAgent,
    });

    await broadcastTokenLifecycleEvent({
      businessId: data.business.id,
      queueId,
      token: data.token,
      eventType: 'created',
    });

    void triggerJoinAlert({
      businessId: data.business.id,
      tokenId: data.token.id,
    });

    const { id: _internalBizId, ...publicBusiness } = data.business;
    return res.status(201).json({
      ...data,
      business: publicBusiness,
    });
  } catch (error) {
    return next(error);
  }
}

export async function trackToken(req, res, next) {
  try {
    const trackingToken = trackingTokenSchema.parse(req.params.trackingToken);
    const data = await getPublicTokenTracking(trackingToken);
    return res.status(200).json(data);
  } catch (error) {
    return next(error);
  }
}

export async function cancelToken(req, res, next) {
  try {
    const trackingToken = trackingTokenSchema.parse(req.params.trackingToken);
    const { ipAddress, userAgent } = getRequestMeta(req);
    const result = await cancelPublicToken(trackingToken, { ipAddress, userAgent });

    await broadcastTokenLifecycleEvent({
      businessId: result.businessId,
      queueId: result.queueId,
      token: result.token,
      eventType: 'updated',
    });

    void triggerNextInLineAlert({
      businessId: result.businessId,
      sessionId: result.sessionId,
    });

    return res.status(200).json({ token: result.token });
  } catch (error) {
    return next(error);
  }
}

export async function getDisplay(req, res, next) {
  try {
    const queueId = uuidSchema.parse(req.params.queueId);
    const data = await getPublicDisplayData(queueId);
    return res.status(200).json(data);
  } catch (error) {
    return next(error);
  }
}
