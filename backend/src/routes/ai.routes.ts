import { Router } from 'express';
import { AiController } from '../controllers/ai.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);

router.post('/chat', AiController.chat);
router.get('/conversations', AiController.getConversations);
router.get('/conversations/:id', AiController.getConversationById);
router.post('/rebalance/execute', requireRole(['admin', 'manager', 'lead', 'visitor']), AiController.executeRebalance);
router.post('/tasks/create-from-estimate', requireRole(['admin', 'manager', 'lead', 'visitor']), AiController.createTaskFromEstimate);
router.post('/estimate-task', AiController.estimateTask);

export default router;
