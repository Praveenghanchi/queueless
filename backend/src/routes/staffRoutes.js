import { Router } from 'express';
import {
  create,
  list,
  myQueues,
  update,
  updateAssignments,
} from '../controllers/staffController.js';
import {
  requireAuth,
  requireBusinessMember,
  requireRole,
} from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth, requireBusinessMember);

router.get('/', list);
router.get('/my-queues', myQueues);
router.post('/', requireRole('OWNER', 'MANAGER'), create);
router.patch('/:memberId', requireRole('OWNER', 'MANAGER'), update);
router.put('/:memberId/assignments', requireRole('OWNER', 'MANAGER'), updateAssignments);

export default router;
