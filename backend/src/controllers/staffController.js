import { z } from 'zod';
import {
  addStaffMember,
  getMemberAssignedQueues,
  listStaffMembers,
  replaceStaffAssignments,
  updateStaffMember,
} from '../services/staffService.js';
import { broadcastWaitRecalculated } from '../sockets/queueEvents.js';
import { getRequestMeta } from '../utils/auditLog.js';
import {
  createStaffMemberSchema,
  updateStaffAssignmentsSchema,
  updateStaffMemberSchema,
} from '../validators/staffValidators.js';

const uuidSchema = z.string().uuid('Invalid member ID');

export async function list(req, res, next) {
  try {
    const members = await listStaffMembers(req.auth.businessId);
    return res.status(200).json({ members });
  } catch (error) {
    return next(error);
  }
}

export async function myQueues(req, res, next) {
  try {
    const assignments = await getMemberAssignedQueues(
      req.auth.businessId,
      req.auth.membershipId,
    );
    return res.status(200).json({ assignments });
  } catch (error) {
    return next(error);
  }
}

export async function create(req, res, next) {
  try {
    const input = createStaffMemberSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const member = await addStaffMember({
      businessId: req.auth.businessId,
      actorUserId: req.auth.user.id,
      actorRole: req.auth.role,
      ...input,
      ipAddress,
      userAgent,
    });

    const affectedQueueIds = member.assignments.map((a) => a.queueId);
    if (affectedQueueIds.length > 0) {
      await broadcastWaitRecalculated(req.auth.businessId, affectedQueueIds);
    }

    return res.status(201).json({ member });
  } catch (error) {
    return next(error);
  }
}

export async function update(req, res, next) {
  try {
    const memberId = uuidSchema.parse(req.params.memberId);
    const input = updateStaffMemberSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const member = await updateStaffMember({
      businessId: req.auth.businessId,
      memberId,
      actorUserId: req.auth.user.id,
      actorRole: req.auth.role,
      ...input,
      ipAddress,
      userAgent,
    });

    const affectedQueueIds = member.assignments.map((a) => a.queueId);
    if (affectedQueueIds.length > 0) {
      await broadcastWaitRecalculated(req.auth.businessId, affectedQueueIds);
    }

    return res.status(200).json({ member });
  } catch (error) {
    return next(error);
  }
}

export async function updateAssignments(req, res, next) {
  try {
    const memberId = uuidSchema.parse(req.params.memberId);
    const input = updateStaffAssignmentsSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const { member, affectedQueueIds } = await replaceStaffAssignments({
      businessId: req.auth.businessId,
      memberId,
      actorUserId: req.auth.user.id,
      assignments: input.assignments,
      ipAddress,
      userAgent,
    });

    if (affectedQueueIds.length > 0) {
      await broadcastWaitRecalculated(req.auth.businessId, affectedQueueIds);
    }

    return res.status(200).json({ member });
  } catch (error) {
    return next(error);
  }
}
