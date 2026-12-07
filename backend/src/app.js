import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import apiRoutes from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiRateLimiter } from './middleware/rateLimiters.js';

const app = express();
const allowedOrigins = new Set(
  env.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean),
);

app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);
app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / non-browser requests (no Origin header) and allowlisted origins
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  }),
);
app.use(
  express.json({
    limit: '256kb',
    verify(req, _res, buf) {
      req.rawBody = buf;
    },
  }),
);
app.use(express.urlencoded({ extended: true, limit: '256kb' }));
app.use(cookieParser());

// Defense-in-depth CSRF Origin/Referer check on browser state-changing requests
const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
app.use((req, res, next) => {
  if (SAFE_HTTP_METHODS.has(req.method) || req.path === '/api/billing/webhook') {
    return next();
  }

  const origin = req.get('origin');
  if (origin) {
    if (!allowedOrigins.has(origin)) {
      return res.status(403).json({
        error: {
          code: 'CSRF_ORIGIN_REJECTED',
          message: 'Cross-origin state-changing request rejected',
        },
      });
    }
    return next();
  }

  const referer = req.get('referer');
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!allowedOrigins.has(refOrigin)) {
        return res.status(403).json({
          error: {
            code: 'CSRF_ORIGIN_REJECTED',
            message: 'Cross-origin referer rejected',
          },
        });
      }
    } catch {
      return res.status(403).json({
        error: {
          code: 'CSRF_ORIGIN_REJECTED',
          message: 'Invalid referer header',
        },
      });
    }
  }

  return next();
});

if (env.NODE_ENV !== 'test') {
  app.use(morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined'));
}

app.use('/api', apiRateLimiter, apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
