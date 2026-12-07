import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { recordAuditLog } from '../utils/auditLog.js';
import {
  generateRandomToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from '../utils/crypto.js';

export function formatSafeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    isPlatformAdmin: user.isPlatformAdmin,
    createdAt: user.createdAt,
  };
}

function resolveActiveMembership(businessMembers = []) {
  return businessMembers.find((member) => member.isActive && member.business?.isActive) ?? null;
}

export function buildAuthContextPayload(user, businessMembers = []) {
  const activeMembership = resolveActiveMembership(businessMembers);

  return {
    user: formatSafeUser(user),
    businessId: activeMembership ? activeMembership.businessId : null,
    role: activeMembership ? activeMembership.role : null,
    membershipId: activeMembership ? activeMembership.id : null,
    business: activeMembership
      ? {
          id: activeMembership.business.id,
          name: activeMembership.business.name,
          slug: activeMembership.business.slug,
          category: activeMembership.business.category,
          address: activeMembership.business.address,
          timezone: activeMembership.business.timezone,
          isActive: activeMembership.business.isActive,
          createdAt: activeMembership.business.createdAt,
        }
      : null,
  };
}

function getSessionExpiryDate() {
  return new Date(Date.now() + env.SESSION_TTL_HOURS * 60 * 60 * 1000);
}

/**
 * Registers a new user and creates an initial DB-backed session.
 */
export async function registerUser({ name, email, phone, password, ipAddress, userAgent }) {
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existing) {
    throw new AppError('An account with this email already exists', 409, 'EMAIL_TAKEN');
  }

  const passwordHash = await hashPassword(password);
  const rawSessionToken = generateRandomToken(32);
  const tokenHash = hashSessionToken(rawSessionToken);
  const expiresAt = getSessionExpiryDate();

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        name,
        email,
        phone,
        passwordHash,
      },
    });

    await tx.userSession.create({
      data: {
        userId: createdUser.id,
        tokenHash,
        ipAddress,
        userAgent,
        expiresAt,
      },
    });

    await recordAuditLog(tx, {
      actorUserId: createdUser.id,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: createdUser.id,
      ipAddress,
      userAgent,
      metadata: { email: createdUser.email },
    });

    return createdUser;
  });

  return {
    auth: buildAuthContextPayload(user, []),
    rawSessionToken,
    expiresAt,
  };
}

/**
 * Authenticates a user with Argon2id and creates a DB-backed session.
 */
export async function loginUser({ email, password, ipAddress, userAgent }) {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      businessMembers: {
        where: { isActive: true },
        orderBy: { createdAt: 'asc' },
        include: {
          business: true,
        },
      },
    },
  });

  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const passwordValid = await verifyPassword(user.passwordHash, password);
  if (!passwordValid) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  const activeMembership = resolveActiveMembership(user.businessMembers);
  if (
    !user.isPlatformAdmin &&
    !activeMembership &&
    user.businessMembers.some((m) => m.isActive && m.business && !m.business.isActive)
  ) {
    throw new AppError(
      'This business workspace is currently suspended. Contact support.',
      403,
      'BUSINESS_SUSPENDED',
    );
  }

  const rawSessionToken = generateRandomToken(32);
  const tokenHash = hashSessionToken(rawSessionToken);
  const expiresAt = getSessionExpiryDate();

  await prisma.$transaction(async (tx) => {
    await tx.userSession.create({
      data: {
        userId: user.id,
        tokenHash,
        ipAddress,
        userAgent,
        expiresAt,
      },
    });

    await recordAuditLog(tx, {
      businessId: activeMembership?.businessId ?? null,
      actorUserId: user.id,
      action: 'USER_LOGGED_IN',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
      userAgent,
    });
  });

  return {
    auth: buildAuthContextPayload(user, user.businessMembers),
    rawSessionToken,
    expiresAt,
  };
}

/**
 * Validates a raw session token against active, non-revoked DB user_sessions.
 */
export async function getSessionContext(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();

  const session = await prisma.userSession.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          businessMembers: {
            where: { isActive: true },
            orderBy: { createdAt: 'asc' },
            include: {
              business: true,
            },
          },
        },
      },
    },
  });

  if (!session || session.revokedAt !== null || session.expiresAt <= now) {
    return null;
  }

  const hasSuspendedBusinessOnly =
    !session.user.isPlatformAdmin &&
    !resolveActiveMembership(session.user.businessMembers) &&
    session.user.businessMembers.some((m) => m.isActive && m.business && !m.business.isActive);

  if (hasSuspendedBusinessOnly) {
    return null;
  }

  const authPayload = buildAuthContextPayload(session.user, session.user.businessMembers);

  return {
    sessionId: session.id,
    expiresAt: session.expiresAt,
    ...authPayload,
  };
}

/**
 * Revokes an active DB session on logout.
 */
export async function logoutSession(rawToken, { ipAddress, userAgent }) {
  if (!rawToken || typeof rawToken !== 'string') {
    return;
  }

  const tokenHash = hashSessionToken(rawToken);
  const session = await prisma.userSession.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          businessMembers: {
            where: { isActive: true },
            orderBy: { createdAt: 'asc' },
            include: { business: true },
          },
        },
      },
    },
  });

  if (!session || session.revokedAt !== null) {
    return;
  }

  const activeMembership = resolveActiveMembership(session.user.businessMembers);

  await prisma.$transaction(async (tx) => {
    await tx.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog(tx, {
      businessId: activeMembership?.businessId ?? null,
      actorUserId: session.userId,
      action: 'USER_LOGGED_OUT',
      entityType: 'UserSession',
      entityId: session.id,
      ipAddress,
      userAgent,
    });
  });
}

/**
 * Revokes all active DB sessions for a user ("Sign out everywhere").
 */
export async function revokeAllUserSessions(userId, businessId, { ipAddress, userAgent }) {
  await prisma.$transaction(async (tx) => {
    await tx.userSession.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    await recordAuditLog(tx, {
      businessId: businessId ?? null,
      actorUserId: userId,
      action: 'USER_LOGGED_OUT_ALL',
      entityType: 'User',
      entityId: userId,
      ipAddress,
      userAgent,
    });
  });
}

/**
 * Deletes expired or long-revoked user_sessions rows to keep the table lean.
 */
export async function pruneExpiredSessions(retentionDays = 14) {
  const now = new Date();
  const revokedCutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);

  const result = await prisma.userSession.deleteMany({
    where: {
      OR: [
        { expiresAt: { lt: now } },
        { revokedAt: { lt: revokedCutoff } },
      ],
    },
  });

  return result.count;
}
