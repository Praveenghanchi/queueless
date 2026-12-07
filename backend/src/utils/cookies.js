import { env } from '../config/env.js';

/**
 * Builds canonical HTTP-only SameSite=Lax cookie options.
 * Respects explicit COOKIE_SECURE=false for HTTP-only local/preview Docker runs
 * while defaulting to secure=true when NODE_ENV=production.
 */
export function buildCookieOptions(req, { expiresAt = null, maxAgeMs = null } = {}) {
  const isHttpsRequest =
    Boolean(req?.secure) || req?.get?.('x-forwarded-proto') === 'https';

  const secure =
    env.COOKIE_SECURE === false
      ? false
      : env.COOKIE_SECURE === true || isHttpsRequest;

  return {
    httpOnly: true,
    secure,
    sameSite: 'lax',
    path: '/',
    ...(expiresAt ? { expires: expiresAt } : {}),
    ...(maxAgeMs !== null ? { maxAge: maxAgeMs } : {}),
  };
}
