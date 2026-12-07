import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';

export async function listServices(businessId) {
  return prisma.service.findMany({
    where: { businessId },
    orderBy: [{ isActive: 'desc' }, { createdAt: 'asc' }],
    include: {
      branch: {
        select: { id: true, name: true },
      },
      _count: {
        select: { queues: true },
      },
    },
  });
}

export async function createService(
  businessId,
  actorUserId,
  { name, description, tokenPrefix, estimatedDuration, branchId },
  { ipAddress, userAgent },
) {
  return prisma.$transaction(async (tx) => {
    let resolvedBranchId = branchId ?? null;
    if (resolvedBranchId) {
      const branch = await tx.businessBranch.findFirst({
        where: { id: resolvedBranchId, businessId, isActive: true },
        select: { id: true },
      });
      if (!branch) {
        throw new AppError('Branch not found for this business', 404, 'BRANCH_NOT_FOUND');
      }
    } else {
      const defaultBranch = await tx.businessBranch.findFirst({
        where: { businessId, isActive: true },
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        select: { id: true },
      });
      resolvedBranchId = defaultBranch?.id ?? null;
    }

    const existingName = await tx.service.findFirst({
      where: {
        businessId,
        name: { equals: name, mode: 'insensitive' },
      },
      select: { id: true },
    });

    if (existingName) {
      throw new AppError(
        `A service named "${name}" already exists`,
        409,
        'SERVICE_NAME_EXISTS',
      );
    }

    const service = await tx.service.create({
      data: {
        businessId,
        branchId: resolvedBranchId,
        name,
        description,
        tokenPrefix: tokenPrefix.toUpperCase(),
        estimatedDuration,
      },
      include: {
        branch: { select: { id: true, name: true } },
        _count: { select: { queues: true } },
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'SERVICE_CREATED',
      entityType: 'Service',
      entityId: service.id,
      ipAddress,
      userAgent,
      metadata: {
        name: service.name,
        tokenPrefix: service.tokenPrefix,
        estimatedDuration: service.estimatedDuration,
      },
    });

    return service;
  });
}

export async function updateService(
  businessId,
  serviceId,
  actorUserId,
  updates,
  { ipAddress, userAgent },
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.service.findFirst({
      where: { id: serviceId, businessId },
    });

    if (!existing) {
      throw new AppError('Service not found', 404, 'SERVICE_NOT_FOUND');
    }

    if (updates.name && updates.name.toLowerCase() !== existing.name.toLowerCase()) {
      const duplicate = await tx.service.findFirst({
        where: {
          businessId,
          id: { not: serviceId },
          name: { equals: updates.name, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppError(
          `A service named "${updates.name}" already exists`,
          409,
          'SERVICE_NAME_EXISTS',
        );
      }
    }

    const service = await tx.service.update({
      where: { id: serviceId },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.description !== undefined ? { description: updates.description } : {}),
        ...(updates.tokenPrefix !== undefined
          ? { tokenPrefix: updates.tokenPrefix.toUpperCase() }
          : {}),
        ...(updates.estimatedDuration !== undefined
          ? { estimatedDuration: updates.estimatedDuration }
          : {}),
        ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
      },
      include: {
        branch: { select: { id: true, name: true } },
        _count: { select: { queues: true } },
      },
    });

    await recordAuditLog(tx, {
      businessId,
      actorUserId,
      action: 'SERVICE_UPDATED',
      entityType: 'Service',
      entityId: service.id,
      ipAddress,
      userAgent,
      metadata: { updatedFields: Object.keys(updates) },
    });

    return service;
  });
}
