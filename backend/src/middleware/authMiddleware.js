import { env } from '../config/env.js';
import { getSessionContext } from '../services/authService.js';
import { AppError } from './errorHandler.js';

/**
 * Authenticates requests using the HTTP-only session cookie backed by user_sessions.
 * Derives user, businessId, and role strictly from the database.
 */
export async function requireAuth(req, _res, next) {
  try {
    const rawToken = req.cookies?.[env.SESSION_COOKIE_NAME];
    if (!rawToken) {
      throw new AppError('Authentication required', 401, 'UNAUTHENTICATED');
    }

    const authContext = await getSessionContext(rawToken);
    if (!authContext) {
      throw new AppError('Session is invalid or expired', 401, 'INVALID_SESSION');
    }

    req.auth = authContext;
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Requires the authenticated user to belong to an active business tenant.
 */
export function requireBusinessMember(req, _res, next) {
  if (!req.auth?.businessId || !req.auth?.role) {
    return next(
      new AppError(
        'Business onboarding must be completed to access this resource',
        403,
        'BUSINESS_ONBOARDING_REQUIRED',
      ),
    );
  }
  return next();
}

/**
 * Enforces RBAC roles derived strictly from the database business_members record.
 * @param {...('OWNER' | 'MANAGER' | 'STAFF')} allowedRoles
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth?.role) {
      return next(
        new AppError('Business membership required', 403, 'BUSINESS_ONBOARDING_REQUIRED'),
      );
    }

    if (!allowedRoles.includes(req.auth.role)) {
      return next(
        new AppError(
          'You do not have permission to perform this action',
          403,
          'INSUFFICIENT_PERMISSIONS',
        ),
      );
    }

    return next();
  };
}

/**
 * Restricts route access to platform administrators.
 */
export function requirePlatformAdmin(req, _res, next) {
  if (!req.auth?.user?.isPlatformAdmin) {
    return next(
      new AppError('Platform administrator access required', 403, 'PLATFORM_ADMIN_REQUIRED'),
    );
  }
  return next();
}
