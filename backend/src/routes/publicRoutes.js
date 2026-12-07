import { Router } from 'express';
import {
  cancelToken,
  getBusinessPage,
  getDisplay,
  joinQueue,
  trackToken,
} from '../controllers/publicController.js';
import { publicJoinRateLimiter } from '../middleware/rateLimiters.js';

const router = Router();

router.get('/businesses/:slug', getBusinessPage);
router.post('/businesses/:slug/queues/:queueId/join', publicJoinRateLimiter, joinQueue);
router.get('/tokens/:trackingToken', trackToken);
router.post('/tokens/:trackingToken/cancel', cancelToken);
router.get('/display/:queueId', getDisplay);

export default router;
