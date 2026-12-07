import { Router } from 'express';
import { create, list, update } from '../controllers/serviceController.js';
import {
  requireAuth,
  requireBusinessMember,
  requireRole,
} from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth, requireBusinessMember);

router.get('/', list);
router.post('/', requireRole('OWNER', 'MANAGER'), create);
router.patch('/:serviceId', requireRole('OWNER', 'MANAGER'), update);

export default router;
