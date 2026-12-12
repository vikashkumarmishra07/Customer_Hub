import { Router } from 'express';
import {
  createPaymentOrder,
  razorpayWebhook,
  simulateTestPaymentSignature,
  verifyPayment,
} from '../controllers/payment.controller';
import { requireAuth } from '../middleware/auth';
import { paymentRateLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import { createPaymentSchema, verifyPaymentSchema } from '../validators/order.validator';

const router = Router();

// Webhook is verified using Razorpay HMAC signature (raw body handled in app.ts)
router.post('/webhook', razorpayWebhook);

router.post(
  '/create',
  requireAuth,
  paymentRateLimiter,
  validateBody(createPaymentSchema),
  createPaymentOrder
);
router.post(
  '/verify',
  requireAuth,
  paymentRateLimiter,
  validateBody(verifyPaymentSchema),
  verifyPayment
);
router.post('/test-simulate', requireAuth, paymentRateLimiter, simulateTestPaymentSignature);

export default router;
