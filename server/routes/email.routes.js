import express from 'express';
import { sendCertificate, sendAdminEmail } from '../controllers/email.controller.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';

const router = express.Router();

router.post('/send-certificate', requireAuth, sendCertificate);
router.post('/send-admin-email', requireAuth, requireAdmin, sendAdminEmail);

export default router;
