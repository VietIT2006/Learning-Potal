import express from 'express';
import { requireAuth, requireAdmin, requireStaff } from '../middleware/auth.js';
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

router.post('/login', adminLogin);
router.post('/create-support', requireAuth, requireAdmin, createSupportUser);
router.post('/send-backup-otp', sendBackupOtp);
router.post('/setup-2fa', requireAuth, requireStaff, setup2FA);
router.post('/confirm-2fa', requireAuth, requireStaff, confirm2FA);
router.post('/disable-2fa', requireAuth, requireStaff, disable2FA);
router.post('/verify-2fa', verify2FA);

export default router;
