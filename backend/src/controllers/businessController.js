import {
  getCurrentBusiness,
  onboardBusiness,
  updateBusinessSettings,
  updateCurrentBusiness,
} from '../services/businessService.js';
import { generateBusinessQr } from '../services/qrService.js';
import { getRequestMeta } from '../utils/auditLog.js';
import {
  onboardBusinessSchema,
  updateBusinessSchema,
  updateBusinessSettingsSchema,
} from '../validators/businessValidators.js';
import { qrQuerySchema } from '../validators/publicValidators.js';

export async function onboard(req, res, next) {
  try {
    const input = onboardBusinessSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const { business, membership } = await onboardBusiness({
      userId: req.auth.user.id,
      ...input,
      ipAddress,
      userAgent,
    });

    return res.status(201).json({
      business,
      membership: {
        id: membership.id,
        role: membership.role,
        businessId: membership.businessId,
      },
    });
  } catch (error) {
    return next(error);
  }
}

export async function getCurrent(req, res, next) {
  try {
    const business = await getCurrentBusiness(req.auth.businessId);
    return res.status(200).json({
      business,
      role: req.auth.role,
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateCurrent(req, res, next) {
  try {
    const input = updateBusinessSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const business = await updateCurrentBusiness(
      req.auth.businessId,
      req.auth.user.id,
      input,
      { ipAddress, userAgent },
    );

    return res.status(200).json({ business });
  } catch (error) {
    return next(error);
  }
}

export async function updateSettings(req, res, next) {
  try {
    const input = updateBusinessSettingsSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const settings = await updateBusinessSettings(
      req.auth.businessId,
      req.auth.user.id,
      input,
      { ipAddress, userAgent },
    );

    return res.status(200).json({ settings });
  } catch (error) {
    return next(error);
  }
}

export async function getCurrentQr(req, res, next) {
  try {
    const query = qrQuerySchema.parse(req.query);
    const result = await generateBusinessQr({
      businessId: req.auth.businessId,
      queueId: query.queueId,
      target: query.target,
      format: query.format,
    });

    if (result.format === 'png') {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="queueless-${result.businessSlug}.png"`,
      );
      return res.status(200).send(result.buffer);
    }

    if (result.format === 'svg') {
      res.setHeader('Content-Type', 'image/svg+xml');
      return res.status(200).send(result.svg);
    }

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}
