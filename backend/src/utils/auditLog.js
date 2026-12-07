/**
 * Extracts client IP address and User-Agent safely from an Express request.
 * @param {import('express').Request | undefined} req
 */
export function getRequestMeta(req) {
  if (!req) {
    return { ipAddress: null, userAgent: null };
  }

  const ipAddress = req.ip ? String(req.ip).slice(0, 64) : null;
  const rawUa = req.get?.('user-agent') ?? req.headers?.['user-agent'];
  const userAgent = rawUa ? String(rawUa).slice(0, 512) : null;

  return { ipAddress, userAgent };
}

/**
 * Writes an entry to audit_logs using either the main Prisma client or an active transaction.
 */
export async function recordAuditLog(
  db,
  {
    businessId = null,
    actorUserId = null,
    action,
    entityType,
    entityId = null,
    ipAddress = null,
    userAgent = null,
    metadata = null,
  },
) {
  return db.auditLog.create({
    data: {
      businessId,
      actorUserId,
      action,
      entityType,
      entityId: entityId ? String(entityId) : null,
      ipAddress,
      userAgent,
      metadata: metadata ?? undefined,
    },
  });
}
