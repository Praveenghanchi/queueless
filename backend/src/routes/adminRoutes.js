import { Router } from 'express';
import {
  auditLogs,
  businesses,
  overview,
  updateBusinessStatus,
  users,
} from '../controllers/adminController.js';
import {
  requireAuth,
  requirePlatformAdmin,
} from '../middleware/authMiddleware.js';

const router = Router();

router.use(requireAuth, requirePlatformAdmin);

router.get('/overview', overview);
router.get('/businesses', businesses);
router.patch('/businesses/:businessId', updateBusinessStatus);
router.get('/users', users);
router.get('/audit-logs', auditLogs);

export default router;
