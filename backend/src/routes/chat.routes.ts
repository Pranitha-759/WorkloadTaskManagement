import { Router } from 'express';
import { ChatController } from '../controllers/chat.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/contacts', ChatController.getContacts);
router.get('/unread', ChatController.getUnreadCount);
router.get('/messages/:peerId', ChatController.getConversation);
router.post('/messages', ChatController.sendMessage);

export default router;
