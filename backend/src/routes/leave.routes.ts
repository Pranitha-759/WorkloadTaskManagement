import { Router } from 'express';
import { LeaveController } from '../controllers/leave.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validateRequest } from '../middleware/validator.middleware.js';
import { createLeaveSchema, reviewLeaveSchema } from '../validators/schemas.js';
import { logActivity } from '../middleware/audit.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', LeaveController.getLeaves);
router.post(
  '/',
  requireRole(['admin', 'manager', 'lead', 'employee', 'visitor']),
  validateRequest({ body: createLeaveSchema }),
  logActivity('request_leave', 'leaves'),
  LeaveController.requestLeave
);
router.patch(
  ['/:id/approve', '/:id/approved'],
  requireRole(['admin', 'manager', 'visitor']),
  validateRequest({ body: reviewLeaveSchema }),
  logActivity('approve_leave', 'leaves'),
  LeaveController.approveLeave
);
router.patch(
  ['/:id/reject', '/:id/rejected'],
  requireRole(['admin', 'manager', 'visitor']),
  validateRequest({ body: reviewLeaveSchema }),
  logActivity('reject_leave', 'leaves'),
  LeaveController.rejectLeave
);
router.patch('/:id/cancel', requireRole(['admin', 'manager', 'lead', 'employee', 'visitor']), LeaveController.cancelLeave);

export default router;

