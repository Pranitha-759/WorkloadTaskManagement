import { Router } from 'express';
import { TaskController } from '../controllers/task.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { validateRequest } from '../middleware/validator.middleware.js';
import {
  createTaskSchema,
  updateTaskSchema,
  toggleTaskStageSchema,
  addTaskStageSchema,
  addStageCommentSchema,
  taskAttachmentSchema,
  submitTaskDeliverableSchema,
} from '../validators/schemas.js';
import { logActivity } from '../middleware/audit.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', TaskController.getTasks);
router.get('/:id', TaskController.getTaskById);

router.post(
  '/',
  requireRole(['admin', 'manager', 'lead', 'visitor']),
  validateRequest({ body: createTaskSchema }),
  logActivity('create_task', 'tasks'),
  TaskController.createTask
);

router.patch(
  '/:id',
  requireRole(['admin', 'manager', 'lead', 'employee', 'visitor']),
  validateRequest({ body: updateTaskSchema }),
  logActivity('update_task', 'tasks'),
  TaskController.updateTask
);

router.post('/:id/comments', requireRole(['admin', 'manager', 'lead', 'employee', 'visitor']), TaskController.addComment);

router.post(
  '/:id/attachments',
  requireRole(['admin', 'manager', 'lead', 'employee', 'visitor']),
  validateRequest({ body: taskAttachmentSchema }),
  TaskController.addAttachment
);

router.post(
  '/:id/submit-work',
  requireRole(['admin', 'manager', 'lead', 'employee', 'visitor']),
  validateRequest({ body: submitTaskDeliverableSchema }),
  TaskController.submitWork
);

router.delete(
  '/:id/attachments/:attachmentId',
  requireRole(['admin', 'manager', 'lead', 'visitor']),
  TaskController.removeAttachment
);

router.post(
  '/:id/stages',
  requireRole(['admin', 'manager', 'lead', 'visitor']),
  validateRequest({ body: addTaskStageSchema }),
  TaskController.addStage
);

router.patch(
  '/:id/stages/:stageId',
  requireRole(['admin', 'manager', 'lead', 'employee', 'visitor']),
  validateRequest({ body: toggleTaskStageSchema }),
  TaskController.toggleStage
);

router.post(
  '/:id/stages/:stageId/comments',
  requireRole(['admin', 'manager', 'lead', 'employee', 'visitor']),
  validateRequest({ body: addStageCommentSchema }),
  TaskController.addStageComment
);

router.delete(
  '/:id/stages/:stageId',
  requireRole(['admin', 'manager', 'lead', 'visitor']),
  TaskController.removeStage
);

router.delete(
  '/:id',
  requireRole(['admin', 'manager', 'visitor']),
  logActivity('delete_task', 'tasks'),
  TaskController.deleteTask
);

export default router;

