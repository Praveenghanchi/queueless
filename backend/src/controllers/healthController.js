import { env } from '../config/env.js';
import { checkDatabaseConnection } from '../config/prisma.js';
import { logger } from '../utils/logger.js';

/**
 * Health check endpoint verifying Express runtime and PostgreSQL connectivity.
 */
export async function getHealth(req, res) {
  let dbConnected = false;

  try {
    dbConnected = await checkDatabaseConnection();
  } catch (error) {
    logger.error('Health check database failure', { message: error.message });
  }

  const payload = {
    status: dbConnected ? 'ok' : 'degraded',
    service: 'queueless-api',
    environment: env.NODE_ENV,
    database: dbConnected ? 'connected' : 'disconnected',
    uptimeSeconds: Number(process.uptime().toFixed(2)),
    timestamp: new Date().toISOString(),
  };

  return res.status(dbConnected ? 200 : 503).json(payload);
}
