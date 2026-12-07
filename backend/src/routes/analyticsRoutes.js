import { Router } from 'express';
import { getHistory, getOverview } from '../controllers/analyticsController.js';
import {
  requireAuth,
  requireBusinessMember,
  requireRole,
} from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth, requireBusinessMember, requireRole('OWNER', 'MANAGER'));

router.get('/overview', getOverview);
router.get('/history', getHistory);

export default router;
