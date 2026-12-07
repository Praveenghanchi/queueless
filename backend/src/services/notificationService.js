import { env } from '../config/env.js';
import { getPlanDefinition } from '../config/plans.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';
import { logger } from '../utils/logger.js';
import { getMonthWindowStart } from './billingService.js';
import { normalizePhoneNumber } from './publicService.js';

function getNotificationProviderStatus() {
  const twilioReady =
    env.NOTIFICATION_PROVIDER === 'twilio' &&
    Boolean(env.TWILIO_ACCOUNT_SID) &&
    Boolean(env.TWILIO_AUTH_TOKEN);

  return {
    provider: twilioReady ? 'twilio' : 'sandbox',
    smsConfigured: twilioReady && Boolean(env.TWILIO_SMS_FROM),
    whatsappConfigured: twilioReady && Boolean(env.TWILIO_WHATSAPP_FROM),
  };
}

function getEnabledMessagingChannels(channelsJson) {
  if (!Array.isArray(channelsJson)) return [];
  return channelsJson.filter((c) => c === 'SMS' || c === 'WHATSAPP');
}

async function sendViaTwilio({ channel, to, body }) {
  const sid = env.TWILIO_ACCOUNT_SID;
  const auth = Buffer.from(`${sid}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');

  const fromNumber =
    channel === 'WHATSAPP'
      ? env.TWILIO_WHATSAPP_FROM.startsWith('whatsapp:')
        ? env.TWILIO_WHATSAPP_FROM
        : `whatsapp:${env.TWILIO_WHATSAPP_FROM}`
      : env.TWILIO_SMS_FROM;

  const toNumber =
    channel === 'WHATSAPP'
      ? to.startsWith('whatsapp:')
        ? to
        : `whatsapp:${to}`
      : to;

  if (!fromNumber) {
    throw new Error(`Twilio sender number missing for channel ${channel}`);
  }

  const formBody = new URLSearchParams({
    From: fromNumber,
    To: toNumber,
    Body: body,
  });

  const res = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formBody.toString(),
    },
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => 'Twilio request failed');
    throw new Error(`Twilio HTTP ${res.status}: ${errText}`);
  }

  return res.json();
}

/**
 * Checks monthly SMS/WhatsApp plan quota, delivers via Twilio or Sandbox,
 * and records the notification in the notifications table.
 */
export async function dispatchNotification({
  businessId,
  tokenId = null,
  channel,
  recipient,
  message,
}) {
  const normalized = normalizePhoneNumber(recipient);
  if (!normalized) {
    return null;
  }

  const monthStart = getMonthWindowStart();
  const [subscription, monthlySent] = await Promise.all([
    prisma.subscription.findUnique({
      where: { businessId },
      select: { plan: true, status: true },
    }),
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
    subscription?.status === 'CANCELLED' ? 'FREE' : subscription?.plan || 'FREE';
  const planDef = getPlanDefinition(effectivePlanId);
  const monthlyLimit = planDef.limits.monthlyAlerts;

  if (monthlyLimit !== null && monthlySent >= monthlyLimit) {
    logger.warn('Monthly SMS/WhatsApp alert quota reached', {
      businessId,
      plan: effectivePlanId,
      monthlySent,
      monthlyLimit,
    });
    return prisma.notification.create({
      data: {
        businessId,
        tokenId,
        channel,
        recipient: normalized,
        message: `${message} [Blocked: Monthly ${planDef.name} alert quota reached]`,
        status: 'FAILED',
      },
    });
  }

  const providerStatus = getNotificationProviderStatus();
  let status = 'SENT';
  let sentAt = new Date();

  if (providerStatus.provider === 'twilio') {
    try {
      await sendViaTwilio({ channel, to: normalized, body: message });
    } catch (error) {
      logger.error('Twilio alert delivery failed', {
        businessId,
        channel,
        message: error.message,
      });
      status = 'FAILED';
      sentAt = null;
    }
  } else {
    logger.info(`[SANDBOX ${channel}] -> ${normalized}: ${message}`);
  }

  return prisma.notification.create({
    data: {
      businessId,
      tokenId,
      channel,
      recipient: normalized,
      message,
      status,
      sentAt,
    },
  });
}

export async function getNotificationSettings(businessId) {
  const monthStart = getMonthWindowStart();

  const [preferences, subscription, monthlySent] = await Promise.all([
    prisma.notificationPreference.upsert({
      where: { businessId },
      update: {},
      create: { businessId },
    }),
    prisma.subscription.findUnique({
      where: { businessId },
      select: { plan: true, status: true },
    }),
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
    subscription?.status === 'CANCELLED' ? 'FREE' : subscription?.plan || 'FREE';
  const planDef = getPlanDefinition(effectivePlanId);

  return {
    preferences,
    providerStatus: getNotificationProviderStatus(),
    quota: {
      plan: planDef.id,
      monthlyAlertsUsed: monthlySent,
      monthlyAlertsLimit: planDef.limits.monthlyAlerts,
    },
  };
}

export async function updateNotificationSettings(
  businessId,
  actorUserId,
  updates,
  { ipAddress, userAgent },
) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.notificationPreference.upsert({
      where: { businessId },
      update: {
        ...(updates.notifyOnJoin !== undefined ? { notifyOnJoin: updates.notifyOnJoin } : {}),
        ...(updates.notifyWhenNext !== undefined
          ? { notifyWhenNext: updates.notifyWhenNext }
          : {}),
        ...(updates.notifyOnCall !== undefined ? { notifyOnCall: updates.notifyOnCall } : {}),
        ...(updates.channels !== undefined ? { channels: updates.channels } : {}),
      },
      create: {
        businessId,
        ...(updates.notifyOnJoin !== undefined ? { notifyOnJoin: updates.notifyOnJoin } : {}),
        ...(updates.notifyWhenNext !== undefined
          ? { notifyWhenNext: updates.notifyWhenNext }
          : {}),
        ...(updates.notifyOnCall !== undefined ? { notifyOnCall: updates.notifyOnCall } : {}),
        ...(updates.channels !== undefined ? { channels: updates.channels } : {}),
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'NOTIFICATION_PREFERENCES_UPDATED',
      entityType: 'NotificationPreference',
      entityId: updated.id,
      ipAddress,
      userAgent,
      metadata: updates,
    });

    return updated;
  });
}

export async function listNotificationLogs(businessId, limit = 50) {
  return prisma.notification.findMany({
    where: { businessId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      token: {
        select: { id: true, tokenCode: true, customerName: true },
      },
    },
  });
}

export async function sendTestAlert({
  businessId,
  actorUserId,
  channel,
  recipient,
  message,
  ipAddress,
  userAgent,
}) {
  const notification = await dispatchNotification({
    businessId,
    tokenId: null,
    channel,
    recipient,
    message,
  });

  if (!notification) {
    throw new AppError('Invalid recipient phone number', 400, 'INVALID_RECIPIENT');
  }

  await recordAuditLog(prisma, {
    businessId,
    actorUserId,
    action: 'TEST_NOTIFICATION_SENT',
    entityType: 'Notification',
    entityId: notification.id,
    ipAddress,
    userAgent,
    metadata: { channel, status: notification.status },
  });

  return notification;
}

/**
 * Automatic trigger: Customer joined queue with a phone number.
 */
export async function triggerJoinAlert({ businessId, tokenId }) {
  try {
    const [prefs, token] = await Promise.all([
      prisma.notificationPreference.findUnique({ where: { businessId } }),
      prisma.token.findFirst({
        where: { id: tokenId, businessId },
        include: {
          business: { select: { name: true } },
          session: {
            include: { queue: { select: { name: true } } },
          },
        },
      }),
    ]);

    if (!prefs?.notifyOnJoin || !token?.customerPhone) return;
    const channels = getEnabledMessagingChannels(prefs.channels);
    if (channels.length === 0) return;

    const trackingUrl = `${env.FRONTEND_URL.replace(/\/+$/, '')}/track/${token.trackingToken}`;
    const msg = `Hi ${token.customerName}, your QueueLess token ${token.tokenCode} at ${token.business.name} (${token.session.queue.name}) is confirmed. Track live: ${trackingUrl}`;

    for (const channel of channels) {
      await dispatchNotification({
        businessId,
        tokenId: token.id,
        channel,
        recipient: token.customerPhone,
        message: msg,
      });
    }
  } catch (error) {
    logger.warn('Failed to process join SMS/WhatsApp alert', {
      message: error.message,
      tokenId,
    });
  }
}

/**
 * Automatic trigger: Token has been called / recalled.
 */
export async function triggerCallAlert({ businessId, tokenId }) {
  try {
    const [prefs, token] = await Promise.all([
      prisma.notificationPreference.findUnique({ where: { businessId } }),
      prisma.token.findFirst({
        where: { id: tokenId, businessId },
        include: {
          business: { select: { name: true } },
          session: {
            include: { queue: { select: { name: true } } },
          },
        },
      }),
    ]);

    if (!prefs?.notifyOnCall || !token?.customerPhone) return;
    const channels = getEnabledMessagingChannels(prefs.channels);
    if (channels.length === 0) return;

    const msg = `It's your turn! Token ${token.tokenCode} has been called at ${token.business.name} (${token.session.queue.name}). Please proceed to the counter now.`;

    for (const channel of channels) {
      await dispatchNotification({
        businessId,
        tokenId: token.id,
        channel,
        recipient: token.customerPhone,
        message: msg,
      });
    }
  } catch (error) {
    logger.warn('Failed to process call SMS/WhatsApp alert', {
      message: error.message,
      tokenId,
    });
  }
}

/**
 * Automatic trigger: Notify the next WAITING customer in line (when they reach #1 waiting).
 */
export async function triggerNextInLineAlert({ businessId, sessionId }) {
  try {
    const prefs = await prisma.notificationPreference.findUnique({ where: { businessId } });
    if (!prefs?.notifyWhenNext) return;
    const channels = getEnabledMessagingChannels(prefs.channels);
    if (channels.length === 0) return;

    const nextWaiting = await prisma.token.findFirst({
      where: {
        businessId,
        sessionId,
        status: 'WAITING',
      },
      orderBy: { sequenceNumber: 'asc' },
      include: {
        business: { select: { name: true } },
        session: {
          include: { queue: { select: { name: true } } },
        },
      },
    });

    if (!nextWaiting?.customerPhone) return;

    const alreadyNotified = await prisma.notification.findFirst({
      where: {
        businessId,
        tokenId: nextWaiting.id,
        message: { contains: 'next in line' },
      },
      select: { id: true },
    });
    if (alreadyNotified) return;

    const msg = `Get ready! You are next in line at ${nextWaiting.business.name} (${nextWaiting.session.queue.name}) with token ${nextWaiting.tokenCode}.`;

    for (const channel of channels) {
      await dispatchNotification({
        businessId,
        tokenId: nextWaiting.id,
        channel,
        recipient: nextWaiting.customerPhone,
        message: msg,
      });
    }
  } catch (error) {
    logger.warn('Failed to process next-in-line SMS/WhatsApp alert', {
      message: error.message,
      sessionId,
    });
  }
}
