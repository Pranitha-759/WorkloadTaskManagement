import { Router } from 'express';
import authRoutes from './auth.routes.js';
import userRoutes from './user.routes.js';
import organizationRoutes from './organization.routes.js';
import projectRoutes from './project.routes.js';
import taskRoutes from './task.routes.js';
import workloadRoutes from './workload.routes.js';
import capacityRoutes from './capacity.routes.js';
import assignmentRoutes from './assignment.routes.js';
import leaveRoutes from './leave.routes.js';
import timesheetRoutes from './timesheet.routes.js';
import reportRoutes from './report.routes.js';
import notificationRoutes from './notification.routes.js';
import dashboardRoutes from './dashboard.routes.js';
import metaRoutes from './meta.routes.js';
import alertRoutes from './alert.routes.js';
import aiRoutes from './ai.routes.js';
import contactRoutes from './contact.routes.js';
import doubtSessionRoutes from './doubt-session.routes.js';
import chatRoutes from './chat.routes.js';

const router = Router();

router.use('/auth', authRoutes);
router.use('/contact', contactRoutes);
router.use('/users', userRoutes);
router.use('/', organizationRoutes); // /centres, /departments, /teams, /organization, /hierarchy
router.use('/projects', projectRoutes);
router.use('/tasks', taskRoutes);
router.use('/workload', workloadRoutes);
router.use('/capacity', capacityRoutes);
router.use('/assignments', assignmentRoutes);
router.use('/leaves', leaveRoutes);
router.use('/timesheets', timesheetRoutes);
router.use('/reports', reportRoutes);
router.use('/notifications', notificationRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/alerts', alertRoutes);
router.use('/ai', aiRoutes);
router.use('/doubt-sessions', doubtSessionRoutes);
router.use('/chat', chatRoutes);
router.use('/', metaRoutes); // /skills, /holidays, /audit-logs

export default router;

