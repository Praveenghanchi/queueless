import { z } from 'zod';
import {
  getPlatformOverview,
  listAllBusinesses,
  listAllUsers,
  listPlatformAuditLogs,
  setBusinessActiveStatus,
} from '../services/adminService.js';
import { getRequestMeta } from '../utils/auditLog.js';

const uuidSchema = z.string().uuid('Invalid business ID');
const updateBusinessStatusSchema = z.object({
  isActive: z.boolean({ required_error: 'isActive boolean is required' }),
});
const auditQuerySchema = z.object({
  action: z.string().trim().max(120).optional(),
  businessId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export async function overview(_req, res, next) {
  try {
    const data = await getPlatformOverview();
    return res.status(200).json(data);
  } catch (error) {
    return next(error);
  }
}

export async function businesses(_req, res, next) {
  try {
    const items = await listAllBusinesses();
    return res.status(200).json({ businesses: items });
  } catch (error) {
    return next(error);
  }
}

export async function updateBusinessStatus(req, res, next) {
  try {
    const businessId = uuidSchema.parse(req.params.businessId);
    const { isActive } = updateBusinessStatusSchema.parse(req.body);
    const meta = getRequestMeta(req);
    const business = await setBusinessActiveStatus(
      businessId,
      isActive,
      req.auth.user.id,
      meta,
    );
    return res.status(200).json({ business });
  } catch (error) {
    return next(error);
  }
}

export async function users(_req, res, next) {
  try {
    const items = await listAllUsers();
    return res.status(200).json({ users: items });
  } catch (error) {
    return next(error);
  }
}

export async function auditLogs(req, res, next) {
  try {
    const filters = auditQuerySchema.parse(req.query);
    const logs = await listPlatformAuditLogs(filters);
    return res.status(200).json({ auditLogs: logs });
  } catch (error) {
    return next(error);
  }
}
