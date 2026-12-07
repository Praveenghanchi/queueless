import { getPlanDefinition } from '../config/plans.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';
import { ensureTodayQueueSessionTx } from './queueSessionService.js';

async function summarizeSessionTokens(tx, businessId, sessionId) {
  const grouped = await tx.token.groupBy({
    by: ['status'],
    where: { businessId, sessionId },
    _count: { _all: true },
  });

  const counts = {
    WAITING: 0,
    CALLED: 0,
    SERVING: 0,
    COMPLETED: 0,
    SKIPPED: 0,
    CANCELLED: 0,
    EXPIRED: 0,
    NO_SHOW: 0,
  };

  for (const row of grouped) {
    counts[row.status] = row._count._all;
  }

  return counts;
}

export async function listQueues(businessId) {
  return prisma.$transaction(async (tx) => {
    const business = await tx.business.findUnique({
      where: { id: businessId },
      select: { timezone: true },
    });
    if (!business) {
      throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
    }

    const queues = await tx.queue.findMany({
      where: { businessId },
      orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
      include: {
        service: {
          select: {
            id: true,
            name: true,
            tokenPrefix: true,
            estimatedDuration: true,
            isActive: true,
          },
        },
        branch: {
          select: { id: true, name: true },
        },
        staffAssignments: {
          where: { isActive: true },
          include: {
            businessMember: {
              include: {
                user: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });

    const enriched = [];
    for (const queue of queues) {
      const { session } = await ensureTodayQueueSessionTx(tx, {
        businessId,
        queueId: queue.id,
        timezone: business.timezone,
      });
      const tokenCounts = await summarizeSessionTokens(tx, businessId, session.id);

      enriched.push({
        ...queue,
        todaySession: {
          ...session,
          tokenCounts,
        },
      });
    }

    return enriched;
  });
}

export async function createQueue(
  businessId,
  actorUserId,
  { serviceId, name, maxCapacity, branchId },
  { ipAddress, userAgent },
) {
  return prisma.$transaction(async (tx) => {
    const business = await tx.business.findUnique({
      where: { id: businessId },
      select: {
        timezone: true,
        subscription: { select: { plan: true, status: true } },
      },
    });
    if (!business) {
      throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
    }

    const effectivePlanId =
      business.subscription?.status === 'CANCELLED'
        ? 'FREE'
        : business.subscription?.plan || 'FREE';
    const planDef = getPlanDefinition(effectivePlanId);
    if (planDef.limits.maxQueues !== null) {
      const activeQueueCount = await tx.queue.count({
        where: { businessId, isActive: true },
      });
      if (activeQueueCount >= planDef.limits.maxQueues) {
        throw new AppError(
          `Your ${planDef.name} plan allows up to ${planDef.limits.maxQueues} active queues. Upgrade in Billing to add more.`,
          403,
          'PLAN_LIMIT_REACHED',
        );
      }
    }

    const service = await tx.service.findFirst({
      where: { id: serviceId, businessId },
      select: { id: true, name: true, branchId: true, isActive: true, tokenPrefix: true, estimatedDuration: true },
    });
    if (!service) {
      throw new AppError('Service not found for this business', 404, 'SERVICE_NOT_FOUND');
    }
    if (!service.isActive) {
      throw new AppError('Cannot create a queue for an inactive service', 409, 'SERVICE_INACTIVE');
    }

    let resolvedBranchId = branchId ?? service.branchId ?? null;
    if (resolvedBranchId) {
      const branch = await tx.businessBranch.findFirst({
        where: { id: resolvedBranchId, businessId, isActive: true },
        select: { id: true },
      });
      if (!branch) {
        throw new AppError('Branch not found for this business', 404, 'BRANCH_NOT_FOUND');
      }
    }

    const duplicate = await tx.queue.findFirst({
      where: {
        businessId,
        name: { equals: name, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new AppError(`A queue named "${name}" already exists`, 409, 'QUEUE_NAME_EXISTS');
    }

    const queue = await tx.queue.create({
      data: {
        businessId,
        serviceId: service.id,
        branchId: resolvedBranchId,
        name,
        maxCapacity,
      },
      include: {
        service: {
          select: {
            id: true,
            name: true,
            tokenPrefix: true,
            estimatedDuration: true,
            isActive: true,
          },
        },
        branch: { select: { id: true, name: true } },
      },
    });

    const { session } = await ensureTodayQueueSessionTx(tx, {
      businessId,
      queueId: queue.id,
      timezone: business.timezone,
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'QUEUE_CREATED',
      entityType: 'Queue',
      entityId: queue.id,
      ipAddress,
      userAgent,
      metadata: {
        name: queue.name,
        serviceId: service.id,
        maxCapacity: queue.maxCapacity,
      },
    });

    return {
      ...queue,
      todaySession: {
        ...session,
        tokenCounts: {
          WAITING: 0,
          CALLED: 0,
          SERVING: 0,
          COMPLETED: 0,
          SKIPPED: 0,
          CANCELLED: 0,
          EXPIRED: 0,
          NO_SHOW: 0,
        },
      },
    };
  });
}

export async function updateQueue(
  businessId,
  queueId,
  actorUserId,
  updates,
  { ipAddress, userAgent },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.queue.findFirst({
      where: { id: queueId, businessId },
    });
    if (!existing) {
      throw new AppError('Queue not found', 404, 'QUEUE_NOT_FOUND');
    }

    if (updates.name && updates.name.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await tx.queue.findFirst({
        where: {
          businessId,
          id: { not: queueId },
          name: { equals: updates.name, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError(
          `A queue named "${updates.name}" already exists`,
          409,
          'QUEUE_NAME_EXISTS',
        );
      }
    }

    const updated = await tx.queue.update({
      where: { id: queueId },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.maxCapacity !== undefined ? { maxCapacity: updates.maxCapacity } : {}),
        ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
      },
      include: {
        service: {
          select: {
            id: true,
            name: true,
            tokenPrefix: true,
            estimatedDuration: true,
            isActive: true,
          },
        },
        branch: { select: { id: true, name: true } },
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'QUEUE_UPDATED',
      entityType: 'Queue',
      entityId: updated.id,
      ipAddress,
      userAgent,
      metadata: { updatedFields: Object.keys(updates) },
    });

    return updated;
  });
}

export async function getQueueSessionDetails(businessId, queueId) {
  return prisma.$transaction(async (tx) => {
    const business = await tx.business.findUnique({
      where: { id: businessId },
      select: { timezone: true },
    });
    if (!business) {
      throw new AppError('Business not found', 404, 'BUSINESS_NOT_FOUND');
    }

    const queue = await tx.queue.findFirst({
      where: { id: queueId, businessId },
      include: {
        service: {
          select: {
            id: true,
            name: true,
            tokenPrefix: true,
            estimatedDuration: true,
            isActive: true,
          },
        },
      },
    });
    if (!queue) {
      throw new AppError('Queue not found', 404, 'QUEUE_NOT_FOUND');
    }

    const { session, rolledOverSessionsCount, expiredTokenCount } =
      await ensureTodayQueueSessionTx(tx, {
        businessId,
        queueId,
        timezone: business.timezone,
      });

    const tokens = await tx.token.findMany({
      where: {
        businessId,
        sessionId: session.id,
      },
      orderBy: { sequenceNumber: 'asc' },
      select: {
        id: true,
        sequenceNumber: true,
        tokenCode: true,
        trackingToken: true,
        customerName: true,
        customerPhone: true,
        status: true,
        isManual: true,
        notes: true,
        joinedAt: true,
        calledAt: true,
        serviceStartedAt: true,
        completedAt: true,
        assignedStaff: {
          select: {
            id: true,
            role: true,
            user: { select: { id: true, name: true } },
          },
        },
      },
    });

    const tokenCounts = await summarizeSessionTokens(tx, businessId, session.id);

    return {
      queue,
      session: {
        ...session,
        tokenCounts,
      },
      tokens,
      rollover: {
        rolledOverSessionsCount,
        expiredTokenCount,
      },
    };
  });
}
