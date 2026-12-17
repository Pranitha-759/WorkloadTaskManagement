import { Router } from 'express';
import { AssignmentController } from '../controllers/assignment.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validateRequest } from '../middleware/validator.middleware.js';
import { smartAssignRecommendSchema, confirmAssignmentSchema } from '../validators/schemas.js';
import { logActivity } from '../middleware/audit.middleware.js';

const router = Router();

router.use(authenticate);

router.post(
  '/recommend',
  requireRole(['admin', 'manager', 'lead', 'visitor']),
  validateRequest({ body: smartAssignRecommendSchema }),
  AssignmentController.recommend
);

router.post(
  '/confirm',
  requireRole(['admin', 'manager', 'lead', 'visitor']),
  validateRequest({ body: confirmAssignmentSchema }),
  logActivity('assign_task', 'assignments'),
  AssignmentController.confirm
);

export default router;

