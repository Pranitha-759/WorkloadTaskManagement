import { Router } from 'express';
import { AlertController } from '../controllers/alert.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/at-risk', AlertController.getAtRiskSummary);
router.post('/scan', requireRole(['admin', 'manager', 'lead', 'visitor']), AlertController.triggerScan);

export default router;
