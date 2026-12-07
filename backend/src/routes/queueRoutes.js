import { Router } from 'express';
import {
  callNext,
  create,
  getSession,
  issueQueueToken,
  list,
  update,
  updateSessionStatus,
} from '../controllers/queueController.js';
import {
  requireAuth,
  requireBusinessMember,
  requireRole,
} from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth, requireBusinessMember);

router.get('/', list);
router.post('/', requireRole('OWNER', 'MANAGER'), create);
router.patch('/:queueId', requireRole('OWNER', 'MANAGER'), update);

router.get('/:queueId/session', getSession);
router.patch(
  '/:queueId/session/status',
  requireRole('OWNER', 'MANAGER', 'STAFF'),
  updateSessionStatus,
);
router.post(
  '/:queueId/tokens',
  requireRole('OWNER', 'MANAGER', 'STAFF'),
  issueQueueToken,
);
router.post(
  '/:queueId/call-next',
  requireRole('OWNER', 'MANAGER', 'STAFF'),
  callNext,
);

export default router;
