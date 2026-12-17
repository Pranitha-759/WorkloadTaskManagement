import { Router } from 'express';
import { DoubtSessionController } from '../controllers/doubt-session.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { validateRequest } from '../middleware/validator.middleware.js';
import {
  bookDoubtSessionSchema,
  updateDoubtSessionStatusSchema,
  submitDoubtNpsSchema,
  toggleDoubtAvailabilitySchema,
} from '../validators/schemas.js';

const router = Router();

router.use(authenticate);

router.get('/mentors', DoubtSessionController.getAvailableMentors);
router.get('/leaderboard', DoubtSessionController.getLeaderboard);
router.get('/', DoubtSessionController.listSessions);

router.post(
  '/',
  validateRequest({ body: bookDoubtSessionSchema }),
  DoubtSessionController.bookSession
);

router.patch(
  '/availability',
  validateRequest({ body: toggleDoubtAvailabilitySchema }),
  DoubtSessionController.toggleMyAvailability
);

router.patch(
  '/:id/status',
  validateRequest({ body: updateDoubtSessionStatusSchema }),
  DoubtSessionController.updateStatus
);

router.post(
  '/:id/rate',
  validateRequest({ body: submitDoubtNpsSchema }),
  DoubtSessionController.submitNpsRating
);

export default router;
