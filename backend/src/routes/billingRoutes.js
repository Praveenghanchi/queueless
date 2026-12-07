import { Router } from 'express';
import {
  cancel,
  checkout,
  getSubscription,
  stripeWebhook,
} from '../controllers/billingController.js';
import {
  requireAuth,
  requireBusinessMember,
  requireRole,
} from '../middleware/authMiddleware.js';

const router = Router();

router.post('/webhook', stripeWebhook);

router.use(requireAuth, requireBusinessMember);
router.get('/subscription', getSubscription);
router.post('/checkout', requireRole('OWNER'), checkout);
router.post('/cancel', requireRole('OWNER'), cancel);

export default router;
