import express from 'express';
import { createPaymentLink, getPaymentStatus, receivePaymentWebhook } from '../controllers/payment.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const router = express.Router();

router.post('/create-payment-link', requireAuth, rateLimit({ max: 5 }), createPaymentLink);
router.get('/payment-status/:orderCode', requireAuth, getPaymentStatus);
router.post('/payment-webhook', receivePaymentWebhook);

export default router;
