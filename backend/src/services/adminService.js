import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';

export async function getPlatformOverview() {
  const now = new Date();
  const startOfUtcDay = new Date(`${now.toISOString().slice(0, 10)}T00:00:00.000Z`);

  const [
    totalBusinesses,
    activeBusinesses,
    totalUsers,
    activeSessions,
    totalTokens,
    tokensToday,
  ] = await Promise.all([
    prisma.business.count(),
    prisma.business.count({ where: { isActive: true } }),
    prisma.user.count(),
    prisma.userSession.count({
      where: {
        revokedAt: null,
        expiresAt: { gt: now },
      },
    }),
    prisma.token.count(),
    prisma.token.count({
      where: {
        joinedAt: { gte: startOfUtcDay },
      },
    }),
  ]);

  return {
    totalBusinesses,
    activeBusinesses,
    totalUsers,
    activeSessions,
    totalTokens,
    tokensToday,
  };
}

export async function listAllBusinesses(limit = 200) {
  return prisma.business.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      subscription: { select: { plan: true, status: true } },
      _count: {
        select: {
          members: true,
          services: true,
          queues: true,
          tokens: true,
        },
      },
    },
  });
}

export async function setBusinessActiveStatus(
  businessId,
  isActive,
  actorUserId,
  { ipAddress, userAgent },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.business.findUnique({
      where: { id: businessId },
      select: { id: true, name: true, isActive: true },
    });
    if (!existing) {
      throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
    }

    const updated = await tx.business.update({
      where: { id: businessId },
      data: { isActive },
      include: {
        subscription: { select: { plan: true, status: true } },
        _count: {
          select: {
            members: true,
            services: true,
            queues: true,
            tokens: true,
          },
        },
      },
    });

    // When suspending a business, immediately revoke active sessions of its non-admin members
    if (isActive === false) {
      const members = await tx.businessMember.findMany({
        where: { businessId, user: { isPlatformAdmin: false } },
        select: { userId: true },
      });
      const memberUserIds = members.map((m) => m.userId);
      if (memberUserIds.length > 0) {
        await tx.userSession.updateMany({
          where: {
            userId: { in: memberUserIds },
            revokedAt: null,
          },
          data: { revokedAt: new Date() },
        });
      }
    }

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'ADMIN_BUSINESS_STATUS_UPDATED',
      entityType: 'Business',
      entityId: businessId,
      ipAddress,
      userAgent,
      metadata: { previousIsActive: existing.isActive, newIsActive: isActive },
    });

    return updated;
  });
}

export async function listAllUsers(limit = 200) {
  return prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      isPlatformAdmin: true,
      createdAt: true,
      businessMembers: {
        select: {
          id: true,
          role: true,
          isActive: true,
          business: {
            select: { id: true, name: true, slug: true, isActive: true },
          },
        },
      },
    },
  });
}

export async function listPlatformAuditLogs({
  action = null,
  businessId = null,
  limit = 50,
} = {}) {
  return prisma.auditLog.findMany({
    where: {
      ...(action ? { action: { contains: action, mode: 'insensitive' } } : {}),
      ...(businessId ? { businessId } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      actorUser: {
        select: { id: true, name: true, email: true },
      },
      business: {
        select: { id: true, name: true, slug: true },
      },
    },
  });
}
