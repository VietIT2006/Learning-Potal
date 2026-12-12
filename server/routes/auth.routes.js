import express from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import {
  loginRequest,
  registerUser,
  checkLoginStatus,
  emailApprove,
  getPendingLogins,
  approveLogin,
  refreshToken
} from '../controllers/auth.controller.js';

const router = express.Router();

// User auth routes
router.post('/user/login-request', loginRequest);
router.post('/user/register', registerUser);
router.get('/auth/check-login-status', checkLoginStatus);
router.get('/auth/email-approve', emailApprove);
router.post('/auth/refresh', refreshToken);

// Admin dashboard routes for regular users' pending logins
router.get('/admin/pending-logins', requireAuth, requireAdmin, getPendingLogins);
router.post('/admin/approve-login', requireAuth, requireAdmin, approveLogin);

export default router;
