import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';
import { slugify } from '../utils/crypto.js';
import { getBusinessDate } from '../utils/dateUtils.js';

async function resolveUniqueBusinessSlug(tx, name, requestedSlug) {
  if (requestedSlug) {
    const existing = await tx.business.findUnique({
      where: { slug: requestedSlug },
      select: { id: true },
    });
    if (existing) {
      throw new AppError(
        'That business URL slug is already taken. Please choose another.',
        409,
        'SLUG_TAKEN',
      );
    }
    return requestedSlug;
  }

  const baseSlug = slugify(name) || 'business';
  let candidate = baseSlug;
  let counter = 1;

  while (true) {
    const existing = await tx.business.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
    counter += 1;
    candidate = `${baseSlug.slice(0, 72)}-${counter}`;
  }
}

/**
 * Onboards a new business tenant for an authenticated user (assigns OWNER role).
 */
export async function onboardBusiness({
  userId,
  name,
  slug,
  category,
  address,
  timezone,
  ipAddress,
  userAgent,
}) {
  return prisma.$transaction(async (tx) => {
    const existingMembership = await tx.businessMember.findFirst({
      where: {
        userId,
        isActive: true,
      },
      select: { id: true, businessId: true },
    });

    if (existingMembership) {
      throw new AppError(
        'This account is already linked to an active business.',
        409,
        'ALREADY_ONBOARDED',
      );
    }

    const finalSlug = await resolveUniqueBusinessSlug(tx, name, slug);

    const business = await tx.business.create({
      data: {
        name,
        slug: finalSlug,
        category,
        address,
        timezone,
      },
    });

    const membership = await tx.businessMember.create({
      data: {
        businessId: business.id,
        userId,
        role: 'OWNER',
        isActive: true,
      },
    });

    await tx.businessBranch.create({
      data: {
        businessId: business.id,
        name: 'Main Branch',
        slug: 'main',
        address,
        timezone,
        isDefault: true,
        isActive: true,
      },
    });

    await tx.businessSetting.create({
      data: {
        businessId: business.id,
      },
    });

    await tx.notificationPreference.create({
      data: {
        businessId: business.id,
      },
    });

    await tx.subscription.create({
      data: {
        businessId: business.id,
        plan: 'FREE',
        status: 'TRIALING',
      },
    });

    await recordAuditLog(tx, {
      businessId: business.id,
      actorUserId: userId,
      action: 'BUSINESS_ONBOARDED',
      entityType: 'Business',
      entityId: business.id,
      ipAddress,
      userAgent,
      metadata: {
        name: business.name,
        slug: business.slug,
        category: business.category,
      },
    });

    return { business, membership };
  });
}

/**
 * Fetches tenant-scoped business overview for the authenticated user's business.
 */
export async function getCurrentBusiness(businessId) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    include: {
      settings: true,
      subscription: true,
      _count: {
        select: {
          members: { where: { isActive: true } },
          branches: { where: { isActive: true } },
          services: { where: { isActive: true } },
          queues: { where: { isActive: true } },
        },
      },
    },
  });

  if (!business) {
    throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
  }

  const { dateValue: todayDate } = getBusinessDate(business.timezone);
  const groupedToday = await prisma.token.groupBy({
    by: ['status'],
    where: {
      businessId,
      session: {
        sessionDate: todayDate,
      },
    },
    _count: { _all: true },
  });

  const todayStats = {
    waiting: 0,
    called: 0,
    serving: 0,
    completed: 0,
    cancelled: 0,
    skipped: 0,
    noShow: 0,
  };
  for (const row of groupedToday) {
    if (row.status === 'WAITING') todayStats.waiting = row._count._all;
    else if (row.status === 'CALLED') todayStats.called = row._count._all;
    else if (row.status === 'SERVING') todayStats.serving = row._count._all;
    else if (row.status === 'COMPLETED') todayStats.completed = row._count._all;
    else if (row.status === 'CANCELLED') todayStats.cancelled = row._count._all;
    else if (row.status === 'SKIPPED') todayStats.skipped = row._count._all;
    else if (row.status === 'NO_SHOW') todayStats.noShow = row._count._all;
  }

  return {
    ...business,
    todayStats,
  };
}

/**
 * Updates business profile strictly scoped to the authenticated session's businessId.
 */
export async function updateCurrentBusiness(
  businessId,
  actorUserId,
  updates,
  { ipAddress, userAgent },
) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.business.update({
      where: { id: businessId },
      data: updates,
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'BUSINESS_UPDATED',
      entityType: 'Business',
      entityId: businessId,
      ipAddress,
      userAgent,
      metadata: { updatedFields: Object.keys(updates) },
    });

    return updated;
  });
}

/**
 * Updates tenant operational & anti-spam settings strictly scoped by businessId.
 */
export async function updateBusinessSettings(
  businessId,
  actorUserId,
  updates,
  { ipAddress, userAgent },
) {
  return prisma.$transaction(async (tx) => {
    const settings = await tx.businessSetting.upsert({
      where: { businessId },
      update: updates,
      create: {
        businessId,
        ...updates,
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'BUSINESS_SETTINGS_UPDATED',
      entityType: 'BusinessSetting',
      entityId: settings.id,
      ipAddress,
      userAgent,
      metadata: { updatedFields: Object.keys(updates) },
    });

    return settings;
  });
}
