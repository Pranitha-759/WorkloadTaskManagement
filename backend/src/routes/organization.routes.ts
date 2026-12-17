import { Router } from 'express';
import { OrganizationController } from '../controllers/organization.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);

router.get('/organization', OrganizationController.getOrganization);
router.get('/hierarchy', OrganizationController.getHierarchy);
router.get('/team-tree', OrganizationController.getTeamTree);
router.get('/organization/team-tree', OrganizationController.getTeamTree);

router.get('/centres', OrganizationController.getCentres);
router.get('/centres/summary', OrganizationController.getCentresSummary);
router.get('/organization/centres/summary', OrganizationController.getCentresSummary);
router.post('/centres', requireRole(['admin', 'visitor']), OrganizationController.createCentre);

router.get('/departments', OrganizationController.getDepartments);
router.post('/departments', requireRole(['admin', 'visitor']), OrganizationController.createDepartment);

router.get('/teams', OrganizationController.getTeams);
router.post('/teams', requireRole(['admin', 'manager', 'visitor']), OrganizationController.createTeam);

export default router;

