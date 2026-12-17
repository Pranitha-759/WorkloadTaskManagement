import { Router } from 'express';
import { UserController } from '../controllers/user.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validateRequest } from '../middleware/validator.middleware.js';
import { registerSchema } from '../validators/schemas.js';
import { logActivity } from '../middleware/audit.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', UserController.getUsers);
router.get('/:id', UserController.getUserById);
router.post(
  '/',
  requireRole(['admin']),
  validateRequest({ body: registerSchema }),
  logActivity('create_user', 'users'),
  UserController.createUser
);
router.patch(
  '/:id',
  requireRole(['admin', 'manager']),
  logActivity('update_user', 'users'),
  UserController.updateUser
);

export default router;

