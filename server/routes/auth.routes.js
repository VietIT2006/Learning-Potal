import express from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import {
  loginRequest,
  registerUser,
  checkLoginStatus,
  emailApprove,
  emailApproveAction,
  getPendingLogins,
  approveLogin,
  refreshToken
} from '../controllers/auth.controller.js';

const router = express.Router();

// User auth routes
router.post('/user/login-request', rateLimit({ max: 8 }), loginRequest);
router.post('/user/register', rateLimit({ max: 5 }), registerUser);
router.get('/auth/check-login-status', rateLimit({ max: 30 }), checkLoginStatus);
router.get('/auth/email-approve', rateLimit({ max: 15 }), emailApprove);
router.post('/auth/email-approve', rateLimit({ max: 5 }), emailApproveAction);
router.post('/auth/refresh', refreshToken);

// Admin dashboard routes for regular users' pending logins
router.get('/admin/pending-logins', requireAuth, requireAdmin, getPendingLogins);
router.post('/admin/approve-login', requireAuth, requireAdmin, approveLogin);

export default router;
