import express from 'express';
import { requireAuth, requireAdmin, requireStaff } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import {
  createSupportUser,
  adminLogin,
  sendBackupOtp,
  setup2FA,
  confirm2FA,
  disable2FA,
  verify2FA
} from '../controllers/adminAuth.controller.js';

const router = express.Router();

router.post('/login', rateLimit({ max: 8 }), adminLogin);
router.post('/create-support', requireAuth, requireAdmin, createSupportUser);
router.post('/send-backup-otp', rateLimit({ max: 3 }), sendBackupOtp);
router.post('/setup-2fa', requireAuth, requireStaff, setup2FA);
router.post('/confirm-2fa', requireAuth, requireStaff, confirm2FA);
router.post('/disable-2fa', requireAuth, requireStaff, disable2FA);
router.post('/verify-2fa', rateLimit({ max: 8 }), verify2FA);

export default router;
