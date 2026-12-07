import { Server } from 'socket.io';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { getSessionContext } from '../services/authService.js';
import { logger } from '../utils/logger.js';
import { setSocketServer } from './queueEvents.js';

const uuidSchema = z.string().uuid();
const slugSchema = z.string().trim().toLowerCase().min(2).max(80).regex(/^[a-z0-9-]+$/);
const trackingTokenSchema = z.string().trim().min(16).max(128).regex(/^[a-zA-Z0-9_-]+$/);

function parseCookieHeader(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;

  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawVal = part.slice(eqIndex + 1).trim();
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

export function initSocketServer(httpServer) {
  const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim());

  const io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    pingInterval: 20000,
    pingTimeout: 15000,
  });

  // Authenticate session cookie when present; allow public display/customer sockets
  // to join ONLY public/token-scoped rooms without business staff privileges.
  io.use(async (socket, next) => {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers?.cookie);
      const rawSessionToken = cookies[env.SESSION_COOKIE_NAME];

      if (rawSessionToken) {
        const authContext = await getSessionContext(rawSessionToken);
        if (authContext) {
          socket.data.auth = authContext;
        }
      }
      return next();
    } catch (error) {
      logger.warn('Socket handshake auth error', { message: error.message });
      return next();
    }
  });

  io.on('connection', (socket) => {
    const auth = socket.data.auth;

    if (auth?.businessId) {
      socket.join(`business:${auth.businessId}`);
    }

    socket.on('join:business', (_payload, ack) => {
      if (!auth?.businessId) {
        ack?.({ ok: false, error: 'UNAUTHENTICATED' });
        return;
      }
      socket.join(`business:${auth.businessId}`);
      ack?.({ ok: true, businessId: auth.businessId });
    });

    socket.on('join:staff-queue', async (payload, ack) => {
      try {
        if (!auth?.businessId) {
          ack?.({ ok: false, error: 'UNAUTHENTICATED' });
          return;
        }
        const queueId = uuidSchema.parse(payload?.queueId);
        const queue = await prisma.queue.findFirst({
          where: { id: queueId, businessId: auth.businessId },
          select: { id: true },
        });
        if (!queue) {
          ack?.({ ok: false, error: 'QUEUE_NOT_FOUND' });
          return;
        }
        socket.join(`queue:staff:${auth.businessId}:${queueId}`);
        ack?.({ ok: true, queueId });
      } catch {
        ack?.({ ok: false, error: 'INVALID_REQUEST' });
      }
    });

    socket.on('leave:staff-queue', (payload) => {
      const parsed = uuidSchema.safeParse(payload?.queueId);
      if (parsed.success && auth?.businessId) {
        socket.leave(`queue:staff:${auth.businessId}:${parsed.data}`);
      }
    });

    socket.on('join:display', async (payload, ack) => {
      try {
        const queueId = uuidSchema.parse(payload?.queueId);
        const queue = await prisma.queue.findFirst({
          where: { id: queueId, isActive: true, business: { isActive: true } },
          select: { id: true },
        });
        if (!queue) {
          ack?.({ ok: false, error: 'QUEUE_NOT_FOUND' });
          return;
        }
        socket.join(`display:${queueId}`);
        ack?.({ ok: true, queueId });
      } catch {
        ack?.({ ok: false, error: 'INVALID_REQUEST' });
      }
    });

    socket.on('leave:display', (payload) => {
      const parsed = uuidSchema.safeParse(payload?.queueId);
      if (parsed.success) {
        socket.leave(`display:${parsed.data}`);
      }
    });

    socket.on('join:public-business', async (payload, ack) => {
      try {
        const slug = slugSchema.parse(payload?.slug);
        const business = await prisma.business.findUnique({
          where: { slug },
          select: { slug: true, isActive: true },
        });
        if (!business || !business.isActive) {
          ack?.({ ok: false, error: 'BUSINESS_NOT_FOUND' });
          return;
        }
        socket.join(`public:business:${business.slug}`);
        ack?.({ ok: true, slug: business.slug });
      } catch {
        ack?.({ ok: false, error: 'INVALID_REQUEST' });
      }
    });

    socket.on('leave:public-business', (payload) => {
      const parsed = slugSchema.safeParse(payload?.slug);
      if (parsed.success) {
        socket.leave(`public:business:${parsed.data}`);
      }
    });

    socket.on('join:token', async (payload, ack) => {
      try {
        const trackingToken = trackingTokenSchema.parse(payload?.trackingToken);
        const token = await prisma.token.findUnique({
          where: { trackingToken },
          select: { id: true },
        });
        if (!token) {
          ack?.({ ok: false, error: 'TOKEN_NOT_FOUND' });
          return;
        }
        socket.join(`token:${trackingToken}`);
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: 'INVALID_REQUEST' });
      }
    });

    socket.on('leave:token', (payload) => {
      const parsed = trackingTokenSchema.safeParse(payload?.trackingToken);
      if (parsed.success) {
        socket.leave(`token:${parsed.data}`);
      }
    });
  });

  setSocketServer(io);
  logger.info('Socket.IO server initialized');
  return io;
}
