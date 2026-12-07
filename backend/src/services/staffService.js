import { getPlanDefinition } from '../config/plans.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';
import { hashPassword } from '../utils/crypto.js';

function formatMember(member) {
  return {
    id: member.id,
    businessId: member.businessId,
    role: member.role,
    isActive: member.isActive,
    createdAt: member.createdAt,
    user: {
      id: member.user.id,
      name: member.user.name,
      email: member.user.email,
      phone: member.user.phone,
    },
    assignments: (member.staffAssignments || []).map((a) => ({
      id: a.id,
      queueId: a.queueId,
      queueName: a.queue?.name ?? null,
      counterLabel: a.counterLabel,
      isActive: a.isActive,
    })),
  };
}

export async function listStaffMembers(businessId) {
  const members = await prisma.businessMember.findMany({
    where: { businessId },
    orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    include: {
      user: {
        select: { id: true, name: true, email: true, phone: true },
      },
      staffAssignments: {
        where: { isActive: true },
        include: {
          queue: { select: { id: true, name: true, isActive: true } },
        },
      },
    },
  });

  return members.map(formatMember);
}

export async function getMemberAssignedQueues(businessId, membershipId) {
  const assignments = await prisma.staffAssignment.findMany({
    where: {
      businessId,
      businessMemberId: membershipId,
      isActive: true,
      queue: { isActive: true },
    },
    include: {
      queue: {
        include: {
          service: {
            select: {
              id: true,
              name: true,
              tokenPrefix: true,
              estimatedDuration: true,
            },
          },
        },
      },
    },
  });

  return assignments.map((a) => ({
    assignmentId: a.id,
    counterLabel: a.counterLabel,
    queue: a.queue,
  }));
}

export async function addStaffMember({
  businessId,
  actorUserId,
  actorRole,
  name,
  email,
  phone,
  password,
  role,
  queueIds = [],
  counterLabel = null,
  ipAddress = null,
  userAgent = null,
}) {
  if (role === 'MANAGER' && actorRole !== 'OWNER') {
    throw new AppError(
      'Only the business owner can add a Manager',
      403,
      'INSUFFICIENT_PERMISSIONS',
    );
  }

  return prisma.$transaction(async (tx) => {
    const subscription = await tx.subscription.findUnique({
      where: { businessId },
      select: { plan: true, status: true },
    });
    const effectivePlanId =
      subscription?.status === 'CANCELLED' ? 'FREE' : subscription?.plan || 'FREE';
    const planDef = getPlanDefinition(effectivePlanId);
    if (planDef.limits.maxStaff !== null) {
      const activeMemberCount = await tx.businessMember.count({
        where: { businessId, isActive: true },
      });
      if (activeMemberCount >= planDef.limits.maxStaff) {
        throw new AppError(
          `Your ${planDef.name} plan allows up to ${planDef.limits.maxStaff} active team members. Upgrade in Billing to add more.`,
          403,
          'PLAN_LIMIT_REACHED',
        );
      }
    }

    // Verify all requested queueIds belong to this tenant businessId
    const uniqueQueueIds = [...new Set(queueIds)];
    if (uniqueQueueIds.length > 0) {
      const validQueues = await tx.queue.findMany({
        where: { businessId, id: { in: uniqueQueueIds } },
        select: { id: true },
      });
      if (validQueues.length !== uniqueQueueIds.length) {
        throw new AppError(
          'One or more selected queues do not belong to this business',
          400,
          'INVALID_QUEUE_ASSIGNMENT',
        );
      }
    }

    const existingUser = await tx.user.findUnique({
      where: { email },
      include: {
        businessMembers: {
          select: { id: true, businessId: true, isActive: true },
        },
      },
    });

    let targetUserId;
    if (existingUser) {
      if (existingUser.isPlatformAdmin) {
        throw new AppError(
          'This email belongs to a platform administrator and cannot be added as staff',
          409,
          'EMAIL_TAKEN',
        );
      }

      const membershipInThisBiz = existingUser.businessMembers.find(
        (m) => m.businessId === businessId,
      );
      if (membershipInThisBiz?.isActive) {
        throw new AppError(
          'This user is already a member of your business',
          409,
          'ALREADY_MEMBER',
        );
      }

      // Only allow re-activating a previously deactivated member of THIS business.
      // Never hijack independent users or members of other tenants by email.
      if (!membershipInThisBiz) {
        throw new AppError(
          'An account with this email already exists on QueueLess',
          409,
          'EMAIL_TAKEN',
        );
      }

      targetUserId = existingUser.id;
    } else {
      const passwordHash = await hashPassword(password);
      const createdUser = await tx.user.create({
        data: {
          name,
          email,
          phone,
          passwordHash,
        },
      });
      targetUserId = createdUser.id;
    }

    const existingInactiveMember = await tx.businessMember.findUnique({
      where: {
        businessId_userId: {
          businessId,
          userId: targetUserId,
        },
      },
    });

    let member;
    if (existingInactiveMember) {
      member = await tx.businessMember.update({
        where: { id: existingInactiveMember.id },
        data: { role, isActive: true },
      });
    } else {
      member = await tx.businessMember.create({
        data: {
          businessId,
          userId: targetUserId,
          role,
          isActive: true,
        },
      });
    }

    for (const queueId of uniqueQueueIds) {
      await tx.staffAssignment.upsert({
        where: {
          businessMemberId_queueId: {
            businessMemberId: member.id,
            queueId,
          },
        },
        update: {
          isActive: true,
          counterLabel,
        },
        create: {
          businessId,
          businessMemberId: member.id,
          queueId,
          counterLabel,
          isActive: true,
        },
      });
    }

    const hydrated = await tx.businessMember.findUnique({
      where: { id: member.id },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        staffAssignments: {
          where: { isActive: true },
          include: {
            queue: { select: { id: true, name: true, isActive: true } },
          },
        },
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'STAFF_MEMBER_ADDED',
      entityType: 'BusinessMember',
      entityId: member.id,
      ipAddress,
      userAgent,
      metadata: {
        email,
        role,
        assignedQueues: uniqueQueueIds,
      },
    });

    return formatMember(hydrated);
  });
}

export async function updateStaffMember({
  businessId,
  memberId,
  actorUserId,
  actorRole,
  role,
  isActive,
  ipAddress = null,
  userAgent = null,
}) {
  return prisma.$transaction(async (tx) => {
    const target = await tx.businessMember.findFirst({
      where: { id: memberId, businessId },
      include: { user: { select: { id: true, email: true } } },
    });

    if (!target) {
      throw new AppError('Team member not found', 404, 'MEMBER_NOT_FOUND');
    }

    if (target.role === 'OWNER') {
      throw new AppError('Cannot modify the business owner account', 403, 'CANNOT_MODIFY_OWNER');
    }

    if (role === 'MANAGER' && actorRole !== 'OWNER') {
      throw new AppError(
        'Only the business owner can promote a member to Manager',
        403,
        'INSUFFICIENT_PERMISSIONS',
      );
    }

    if (target.userId === actorUserId && isActive === false) {
      throw new AppError('You cannot deactivate your own account', 400, 'CANNOT_DEACTIVATE_SELF');
    }

    const updated = await tx.businessMember.update({
      where: { id: target.id },
      data: {
        ...(role !== undefined ? { role } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        staffAssignments: {
          where: { isActive: true },
          include: {
            queue: { select: { id: true, name: true, isActive: true } },
          },
        },
      },
    });

    // If deactivated, immediately revoke all active DB sessions for that user
    if (isActive === false) {
      await tx.userSession.updateMany({
        where: {
          userId: target.userId,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });
    }

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'STAFF_MEMBER_UPDATED',
      entityType: 'BusinessMember',
      entityId: target.id,
      ipAddress,
      userAgent,
      metadata: {
        role: updated.role,
        isActive: updated.isActive,
      },
    });

    return formatMember(updated);
  });
}

export async function replaceStaffAssignments({
  businessId,
  memberId,
  actorUserId,
  assignments,
  ipAddress = null,
  userAgent = null,
}) {
  return prisma.$transaction(async (tx) => {
    const member = await tx.businessMember.findFirst({
      where: { id: memberId, businessId },
      select: { id: true },
    });
    if (!member) {
      throw new AppError('Team member not found', 404, 'MEMBER_NOT_FOUND');
    }

    const queueIds = [...new Set(assignments.map((a) => a.queueId))];
    if (queueIds.length > 0) {
      const validQueues = await tx.queue.findMany({
        where: { businessId, id: { in: queueIds } },
        select: { id: true },
      });
      if (validQueues.length !== queueIds.length) {
        throw new AppError(
          'One or more queues do not belong to this business',
          400,
          'INVALID_QUEUE_ASSIGNMENT',
        );
      }
    }

    // Deactivate existing assignments not in the new list, upsert new ones
    const previousAssignments = await tx.staffAssignment.findMany({
      where: {
        businessId,
        businessMemberId: member.id,
        isActive: true,
      },
      select: { queueId: true },
    });

    await tx.staffAssignment.updateMany({
      where: {
        businessId,
        businessMemberId: member.id,
      },
      data: { isActive: false },
    });

    for (const item of assignments) {
      await tx.staffAssignment.upsert({
        where: {
          businessMemberId_queueId: {
            businessMemberId: member.id,
            queueId: item.queueId,
          },
        },
        update: {
          isActive: true,
          counterLabel: item.counterLabel ?? null,
        },
        create: {
          businessId,
          businessMemberId: member.id,
          queueId: item.queueId,
          counterLabel: item.counterLabel ?? null,
          isActive: true,
        },
      });
    }

    const hydrated = await tx.businessMember.findUnique({
      where: { id: member.id },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        staffAssignments: {
          where: { isActive: true },
          include: {
            queue: { select: { id: true, name: true, isActive: true } },
          },
        },
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'STAFF_ASSIGNMENTS_UPDATED',
      entityType: 'BusinessMember',
      entityId: member.id,
      ipAddress,
      userAgent,
      metadata: { queueIds },
    });

    return {
      member: formatMember(hydrated),
      affectedQueueIds: [
        ...new Set([...previousAssignments.map((a) => a.queueId), ...queueIds]),
      ],
    };
  });
}
