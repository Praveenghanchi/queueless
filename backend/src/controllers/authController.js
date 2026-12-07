import { env } from '../config/env.js';
import {
  loginUser,
  logoutSession,
  registerUser,
  revokeAllUserSessions,
} from '../services/authService.js';
import { getRequestMeta } from '../utils/auditLog.js';
import { loginSchema, registerSchema } from '../validators/authValidators.js';

function getCookieOptions(expiresAt) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}

export async function register(req, res, next) {
  try {
    const input = registerSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const { auth, rawSessionToken, expiresAt } = await registerUser({
      ...input,
      ipAddress,
      userAgent,
    });

    res.cookie(env.SESSION_COOKIE_NAME, rawSessionToken, getCookieOptions(expiresAt));
    return res.status(201).json(auth);
  } catch (error) {
    return next(error);
  }
}

export async function login(req, res, next) {
  try {
    const input = loginSchema.parse(req.body);
    const { ipAddress, userAgent } = getRequestMeta(req);

    const { auth, rawSessionToken, expiresAt } = await loginUser({
      ...input,
      ipAddress,
      userAgent,
    });

    res.cookie(env.SESSION_COOKIE_NAME, rawSessionToken, getCookieOptions(expiresAt));
    return res.status(200).json(auth);
  } catch (error) {
    return next(error);
  }
}

export async function logout(req, res, next) {
  try {
    const rawToken = req.cookies?.[env.SESSION_COOKIE_NAME];
    const { ipAddress, userAgent } = getRequestMeta(req);

    await logoutSession(rawToken, { ipAddress, userAgent });
    res.clearCookie(env.SESSION_COOKIE_NAME, getCookieOptions());

    return res.status(200).json({ ok: true });
  } catch (error) {
    return next(error);
  }
}

export async function me(req, res) {
  return res.status(200).json({
    user: req.auth.user,
    businessId: req.auth.businessId,
    role: req.auth.role,
    membershipId: req.auth.membershipId,
    business: req.auth.business,
  });
}

export async function logoutAll(req, res, next) {
  try {
    const { ipAddress, userAgent } = getRequestMeta(req);
    await revokeAllUserSessions(req.auth.user.id, req.auth.businessId, {
      ipAddress,
      userAgent,
    });
    res.clearCookie(env.SESSION_COOKIE_NAME, getCookieOptions());
    return res.status(200).json({ ok: true });
  } catch (error) {
    return next(error);
  }
}
