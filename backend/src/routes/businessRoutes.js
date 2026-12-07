import { Router } from 'express';
import {
  getCurrent,
  getCurrentQr,
  onboard,
  updateCurrent,
  updateSettings,
} from '../controllers/businessController.js';
import {
  requireAuth,
  requireBusinessMember,
  requireRole,
} from '../middleware/authMiddleware.js';

const router = Router();

router.post('/onboard', requireAuth, onboard);
router.get('/current', requireAuth, requireBusinessMember, getCurrent);
router.get('/current/qr', requireAuth, requireBusinessMember, getCurrentQr);
router.patch(
  '/current',
  requireAuth,
  requireBusinessMember,
  requireRole('OWNER', 'MANAGER'),
  updateCurrent,
);
router.patch(
  '/current/settings',
  requireAuth,
  requireBusinessMember,
  requireRole('OWNER', 'MANAGER'),
  updateSettings,
);

export default router;
