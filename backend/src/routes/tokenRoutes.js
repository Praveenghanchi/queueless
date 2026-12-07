import { Router } from 'express';
import {
  cancelStaffToken,
  completeToken,
  noShowToken,
  recallToken,
  requeueToken,
  skipToken,
  startToken,
} from '../controllers/tokenController.js';
import {
  requireAuth,
  requireBusinessMember,
  requireRole,
} from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth, requireBusinessMember, requireRole('OWNER', 'MANAGER', 'STAFF'));

router.post('/:tokenId/recall', recallToken);
router.post('/:tokenId/start', startToken);
router.post('/:tokenId/complete', completeToken);
router.post('/:tokenId/skip', skipToken);
router.post('/:tokenId/no-show', noShowToken);
router.post('/:tokenId/cancel', cancelStaffToken);
router.post('/:tokenId/requeue', requeueToken);

export default router;
