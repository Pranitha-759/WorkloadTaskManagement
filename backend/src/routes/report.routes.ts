import { Router } from 'express';
import { ReportController } from '../controllers/report.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/utilization', requireRole(['admin', 'manager', 'visitor']), ReportController.getDepartmentUtilization);
router.get('/projects', requireRole(['admin', 'manager', 'visitor']), ReportController.getEstimatedVsActual);
router.get('/trends', requireRole(['admin', 'manager', 'visitor']), ReportController.getTaskCompletionTrends);
router.get('/export', requireRole(['admin', 'manager', 'visitor']), ReportController.exportReportCSV);

export default router;

