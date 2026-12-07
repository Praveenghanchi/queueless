import http from 'node:http';
import app from './app.js';
import { env } from './config/env.js';
import { checkDatabaseConnection, prisma } from './config/prisma.js';
import { pruneExpiredSessions } from './services/authService.js';
import { initSocketServer } from './sockets/socketServer.js';
import { logger } from './utils/logger.js';

const server = http.createServer(app);
const io = initSocketServer(server);
let cleanupInterval = null;

async function startServer() {
  try {
    await checkDatabaseConnection();
    logger.info('PostgreSQL connection established');

    const pruned = await pruneExpiredSessions().catch(() => 0);
    if (pruned > 0) {
      logger.info(`Pruned ${pruned} expired/revoked user sessions`);
    }
    cleanupInterval = setInterval(() => {
      pruneExpiredSessions().catch((err) =>
        logger.warn('Session cleanup failed', { message: err.message }),
      );
    }, 12 * 60 * 60 * 1000);
    cleanupInterval.unref();

    server.listen(env.PORT, () => {
      logger.info(`QueueLess API listening on http://localhost:${env.PORT}`, {
        env: env.NODE_ENV,
      });
    });
  } catch (error) {
    logger.error('Failed to start server', { message: error.message });
    await prisma.$disconnect();
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  if (cleanupInterval) clearInterval(cleanupInterval);
  io.close();
  server.close(async () => {
    await prisma.$disconnect();
    logger.info('Database connection closed');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
