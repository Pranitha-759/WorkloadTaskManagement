import { Router } from 'express';
import { NotificationController } from '../controllers/notification.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/', NotificationController.getNotifications);
router.get('/announcements', NotificationController.getAnnouncements);
router.post(
  '/announcements',
  requireRole(['admin', 'manager', 'lead', 'visitor']),
  NotificationController.postAnnouncement
);
router.patch('/:id/read', NotificationController.markAsRead);
router.post('/read-all', NotificationController.markAllAsRead);

export default router;

