import { Router } from 'express';
import { ProjectController } from '../controllers/project.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validateRequest } from '../middleware/validator.middleware.js';
import { createProjectSchema } from '../validators/schemas.js';

const router = Router();

router.use(authenticate);

router.get('/', ProjectController.getProjects);
router.post(
  '/',
  requireRole(['admin', 'manager', 'visitor']),
  validateRequest({ body: createProjectSchema }),
  ProjectController.createProject
);
router.patch('/:id', requireRole(['admin', 'manager', 'lead', 'visitor']), ProjectController.updateProject);

export default router;

