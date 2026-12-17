import { Router } from 'express';
import { TimesheetController } from '../controllers/timesheet.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validateRequest } from '../middleware/validator.middleware.js';
import { createTimesheetSchema, reviewTimesheetSchema } from '../validators/schemas.js';
import { logActivity } from '../middleware/audit.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', TimesheetController.getTimesheets);
router.post(
  '/',
  requireRole(['admin', 'manager', 'lead', 'employee', 'visitor']),
  validateRequest({ body: createTimesheetSchema }),
  logActivity('log_time', 'timesheets'),
  TimesheetController.logTime
);
router.patch(
  ['/:id/approve', '/:id/approved'],
  requireRole(['admin', 'manager', 'lead', 'visitor']),
  validateRequest({ body: reviewTimesheetSchema }),
  logActivity('approve_timesheet', 'timesheets'),
  TimesheetController.approveTimesheet
);
router.patch(
  ['/:id/reject', '/:id/rejected'],
  requireRole(['admin', 'manager', 'lead', 'visitor']),
  validateRequest({ body: reviewTimesheetSchema }),
  logActivity('reject_timesheet', 'timesheets'),
  TimesheetController.rejectTimesheet
);

export default router;

