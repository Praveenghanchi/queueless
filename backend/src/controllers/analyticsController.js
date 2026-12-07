import { z } from 'zod';
import {
  getBusinessAnalytics,
  getBusinessTokenHistory,
} from '../services/analyticsService.js';

const overviewQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(7),
});

const historyQuerySchema = z.object({
  queueId: z.string().uuid().optional(),
  status: z
    .enum([
      'WAITING',
      'CALLED',
      'SERVING',
      'COMPLETED',
      'SKIPPED',
      'CANCELLED',
      'EXPIRED',
      'NO_SHOW',
    ])
    .optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export async function getOverview(req, res, next) {
  try {
    const { days } = overviewQuerySchema.parse(req.query);
    const analytics = await getBusinessAnalytics(req.auth.businessId, days);
    return res.status(200).json(analytics);
  } catch (error) {
    return next(error);
  }
}

export async function getHistory(req, res, next) {
  try {
    const filters = historyQuerySchema.parse(req.query);
    const history = await getBusinessTokenHistory(req.auth.businessId, filters);
    return res.status(200).json({ history });
  } catch (error) {
    return next(error);
  }
}
