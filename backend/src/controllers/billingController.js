import {
  cancelPaidSubscription,
  getSubscriptionOverview,
  handleStripeWebhook,
  startPlanCheckout,
} from '../services/billingService.js';
import { getRequestMeta } from '../utils/auditLog.js';
import { checkoutPlanSchema } from '../validators/billingValidators.js';

export async function getSubscription(req, res, next) {
  try {
    const data = await getSubscriptionOverview(req.auth.businessId);
    return res.status(200).json(data);
  } catch (error) {
    return next(error);
  }
}

export async function checkout(req, res, next) {
  try {
    const { plan } = checkoutPlanSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const result = await startPlanCheckout({
      businessId: req.auth.businessId,
      actorUserId: req.auth.user.id,
      plan,
      ipAddress,
      userAgent,
    });

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function cancel(req, res, next) {
  try {
    const { ipAddress, userAgent } = getRequestMeta(req);
    const subscription = await cancelPaidSubscription({
      businessId: req.auth.businessId,
      actorUserId: req.auth.user.id,
      ipAddress,
      userAgent,
    });

    return res.status(200).json({ subscription });
  } catch (error) {
    return next(error);
  }
}

export async function stripeWebhook(req, res, next) {
  try {
    const signatureHeader = req.get('stripe-signature');
    const result = await handleStripeWebhook({
      rawBody: req.rawBody,
      signatureHeader,
      eventBody: req.body,
    });
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}
