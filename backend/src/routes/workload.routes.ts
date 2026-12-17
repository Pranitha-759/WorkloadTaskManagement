import { Router } from 'express';
import { WorkloadController } from '../controllers/workload.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/heatmap', WorkloadController.getHeatmap);
router.get('/teams/summary', WorkloadController.getTeamsWorkload);
router.get('/employees/summary', WorkloadController.getAllEmployeesWorkload);
router.get('/:employeeId', WorkloadController.getEmployeeWorkload);

export default router;

