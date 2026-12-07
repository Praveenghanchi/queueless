import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { PLANS, getPlanDefinition } from '../config/plans.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';

export function getMonthWindowStart(referenceDate = new Date()) {
  return new Date(
    Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), 1, 0, 0, 0, 0),
  );
}

/**
 * Computes tenant subscription, active plan limits, and monthly resource usage.
 */
export async function getSubscriptionOverview(businessId) {
  const monthStart = getMonthWindowStart();

  const [subscription, activeQueuesCount, activeStaffCount, monthlyAlertsUsed] =
    await Promise.all([
      prisma.subscription.upsert({
        where: { businessId },
        update: {},
        create: {
          businessId,
          plan: 'FREE',
          status: 'TRIALING',
        },
      }),
      prisma.queue.count({ where: { businessId, isActive: true } }),
      prisma.businessMember.count({ where: { businessId, isActive: true } }),
      prisma.notification.count({
        where: {
          businessId,
          channel: { in: ['SMS', 'WHATSAPP'] },
          status: 'SENT',
          createdAt: { gte: monthStart },
        },
      }),
    ]);

  const effectivePlanId =
    subscription.status === 'CANCELLED' ? 'FREE' : subscription.plan;
  const currentPlan = getPlanDefinition(effectivePlanId);

  return {
    subscription,
    currentPlan,
    plans: Object.values(PLANS),
    billingProvider:
      env.BILLING_PROVIDER === 'stripe' && env.STRIPE_SECRET_KEY ? 'stripe' : 'sandbox',
    usage: {
      activeQueues: activeQueuesCount,
      activeStaff: activeStaffCount,
      monthlyAlertsUsed,
      monthlyAlertsLimit: currentPlan.limits.monthlyAlerts,
    },
  };
}

/**
 * Initiates a paid plan upgrade via Stripe Checkout (when configured)
 * or instant sandbox activation in local/dev environments.
 */
export async function startPlanCheckout({
  businessId,
  actorUserId,
  plan,
  ipAddress = null,
  userAgent = null,
}) {
  const planDef = PLANS[plan];
  if (!planDef || plan === 'FREE') {
    throw new AppError('Invalid paid plan selected', 400, 'INVALID_PLAN');
  }

  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { id: true, name: true, slug: true },
  });
  if (!business) {
    throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
  }

  const useStripe =
    env.BILLING_PROVIDER === 'stripe' &&
    Boolean(env.STRIPE_SECRET_KEY) &&
    Boolean(plan === 'PRO' ? env.STRIPE_PRICE_PRO : env.STRIPE_PRICE_BUSINESS);

  if (useStripe) {
    const priceId = plan === 'PRO' ? env.STRIPE_PRICE_PRO : env.STRIPE_PRICE_BUSINESS;
    const baseUrl = env.FRONTEND_URL.replace(/\/+$/, '');
    const body = new URLSearchParams({
      mode: 'subscription',
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': '1',
      success_url: `${baseUrl}/dashboard/billing?checkout=success&plan=${plan}`,
      cancel_url: `${baseUrl}/dashboard/billing?checkout=cancelled`,
      'metadata[businessId]': businessId,
      'metadata[plan]': plan,
    });

    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const data = await response.json();
    if (!response.ok || !data.url) {
      throw new AppError(
        data?.error?.message || 'Unable to create Stripe checkout session',
        502,
        'BILLING_PROVIDER_ERROR',
      );
    }

    await recordAuditLog(prisma, {
      businessId,
      actorUserId,
      action: 'BILLING_CHECKOUT_INITIATED',
      entityType: 'Subscription',
      entityId: businessId,
      ipAddress,
      userAgent,
      metadata: { plan, provider: 'stripe', sessionId: data.id },
    });

    return {
      mode: 'stripe',
      checkoutUrl: data.url,
    };
  }

  // Sandbox / instant pilot billing upgrade
  const now = new Date();
  const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const subscription = await prisma.$transaction(async (tx) => {
    const updated = await tx.subscription.upsert({
      where: { businessId },
      update: {
        plan,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
      create: {
        businessId,
        plan,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'SUBSCRIPTION_ACTIVATED',
      entityType: 'Subscription',
      entityId: updated.id,
      ipAddress,
      userAgent,
      metadata: { plan, provider: 'sandbox' },
    });

    return updated;
  });

  return {
    mode: 'sandbox',
    subscription,
  };
}

/**
 * Cancels paid plan and reverts tenant to FREE tier limits.
 */
export async function cancelPaidSubscription({
  businessId,
  actorUserId,
  ipAddress = null,
  userAgent = null,
}) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.subscription.upsert({
      where: { businessId },
      update: {
        plan: 'FREE',
        status: 'CANCELLED',
      },
      create: {
        businessId,
        plan: 'FREE',
        status: 'CANCELLED',
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'SUBSCRIPTION_CANCELLED',
      entityType: 'Subscription',
      entityId: updated.id,
      ipAddress,
      userAgent,
    });

    return updated;
  });
}

function verifyStripeSignature(rawBody, signatureHeader, webhookSecret) {
  if (!rawBody || !signatureHeader || !webhookSecret) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k?.trim(), v?.trim()];
    }),
  );
  if (!parts.t || !parts.v1) return false;

  // Reject replayed webhook events older than 5 minutes
  const timestampSeconds = Number(parts.t);
  const nowSeconds = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(timestampSeconds) || Math.abs(nowSeconds - timestampSeconds) > 300) {
    return false;
  }

  const payload = `${parts.t}.${rawBody.toString('utf8')}`;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(payload)
    .digest('hex');

  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, 'utf8'),
      Buffer.from(parts.v1, 'utf8'),
    );
  } catch {
    return false;
  }
}

/**
 * Handles Stripe webhook events when STRIPE_WEBHOOK_SECRET is configured.
 */
export async function handleStripeWebhook({ rawBody, signatureHeader, eventBody }) {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    throw new AppError('Stripe webhook secret is not configured', 503, 'WEBHOOK_NOT_CONFIGURED');
  }

  const valid = verifyStripeSignature(rawBody, signatureHeader, env.STRIPE_WEBHOOK_SECRET);
  if (!valid) {
    throw new AppError('Invalid Stripe webhook signature', 400, 'INVALID_SIGNATURE');
  }

  const eventType = eventBody?.type;
  const obj = eventBody?.data?.object;
  const businessId = obj?.metadata?.businessId;
  const plan = obj?.metadata?.plan;

  if (eventType === 'checkout.session.completed' && businessId && PLANS[plan]) {
    const now = new Date();
    const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    await prisma.subscription.upsert({
      where: { businessId },
      update: {
        plan,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
      create: {
        businessId,
        plan,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
    });
  } else if (eventType === 'invoice.payment_failed' && businessId) {
    await prisma.subscription.updateMany({
      where: { businessId },
      data: { status: 'PAST_DUE' },
    });
  } else if (eventType === 'customer.subscription.deleted' && businessId) {
    await prisma.subscription.updateMany({
      where: { businessId },
      data: { plan: 'FREE', status: 'CANCELLED' },
    });
  }

  return { received: true };
}
