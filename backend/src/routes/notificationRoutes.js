import { Router } from 'express';
import {
  getLogs,
  getPreferences,
  sendTest,
  updatePreferences,
} from '../controllers/notificationController.js';
import {
  requireAuth,
  requireBusinessMember,
  requireRole,
} from '../middleware/authMiddleware.js';
import { testNotificationRateLimiter } from '../middleware/rateLimiters.js';

const router = Router();

router.use(requireAuth, requireBusinessMember, requireRole('OWNER', 'MANAGER'));

router.get('/preferences', getPreferences);
router.patch('/preferences', updatePreferences);
router.get('/logs', getLogs);
router.post('/test', testNotificationRateLimiter, sendTest);

export default router;
