import { z } from 'zod';
import {
  getNotificationSettings,
  listNotificationLogs,
  sendTestAlert,
  updateNotificationSettings,
} from '../services/notificationService.js';
import { getRequestMeta } from '../utils/auditLog.js';
import {
  sendTestNotificationSchema,
  updateNotificationPreferencesSchema,
} from '../validators/notificationValidators.js';

const logsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export async function getPreferences(req, res, next) {
  try {
    const data = await getNotificationSettings(req.auth.businessId);
    return res.status(200).json(data);
  } catch (error) {
    return next(error);
  }
}

export async function updatePreferences(req, res, next) {
  try {
    const input = updateNotificationPreferencesSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);
    const preferences = await updateNotificationSettings(
      req.auth.businessId,
      req.auth.user.id,
      input,
      { ipAddress, userAgent },
    );
    return res.status(200).json({ preferences });
  } catch (error) {
    return next(error);
  }
}

export async function getLogs(req, res, next) {
  try {
    const { limit } = logsQuerySchema.parse(req.query);
    const notifications = await listNotificationLogs(req.auth.businessId, limit);
    return res.status(200).json({ notifications });
  } catch (error) {
    return next(error);
  }
}

export async function sendTest(req, res, next) {
  try {
    const input = sendTestNotificationSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);
    const notification = await sendTestAlert({
      businessId: req.auth.businessId,
      actorUserId: req.auth.user.id,
      ...input,
      ipAddress,
      userAgent,
    });
    return res.status(201).json({ notification });
  } catch (error) {
    return next(error);
  }
}
