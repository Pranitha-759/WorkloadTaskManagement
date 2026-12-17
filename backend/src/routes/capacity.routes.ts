import { Router } from 'express';
import { CapacityController } from '../controllers/capacity.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/:employeeId', CapacityController.getEmployeeCapacity);

export default router;

