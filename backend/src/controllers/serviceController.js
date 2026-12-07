import { z } from 'zod';
import {
  createService,
  listServices,
  updateService,
} from '../services/serviceCatalogService.js';
import { getRequestMeta } from '../utils/auditLog.js';
import {
  createServiceSchema,
  updateServiceSchema,
} from '../validators/serviceValidators.js';

const uuidSchema = z.string().uuid('Invalid service ID');

export async function list(req, res, next) {
  try {
    const services = await listServices(req.auth.businessId);
    return res.status(200).json({ services });
  } catch (error) {
    return next(error);
  }
}

export async function create(req, res, next) {
  try {
    const input = createServiceSchema.parse(req.body);
    const meta = getRequestMeta(req);
    const service = await createService(req.auth.businessId, req.auth.user.id, input, meta);
    return res.status(201).json({ service });
  } catch (error) {
    return next(error);
  }
}

export async function update(req, res, next) {
  try {
    const serviceId = uuidSchema.parse(req.params.serviceId);
    const input = updateServiceSchema.parse(req.body);
    const meta = getRequestMeta(req);
    const service = await updateService(
      req.auth.businessId,
      serviceId,
      req.auth.user.id,
      input,
      meta,
    );
    return res.status(200).json({ service });
  } catch (error) {
    return next(error);
  }
}
