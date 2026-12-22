import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { SmartAssignService } from '../services/smart-assign.service.js';

export class AssignmentController {
  static async recommend(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const result = await SmartAssignService.getScopedRecommendations({
        ...req.body,
        organizationId: orgId!,
        requesterId: req.user?._id?.toString(),
        requesterRole: req.user?.role,
        requesterDepartmentId: req.user?.departmentId?.toString(),
      });

      res.status(200).json({
        success: true,
        count: result.recommendations.length,
        scope: result.scope,
        requesterRole: result.requesterRole,
        selectedManagerId: result.selectedManagerId,
        myTeams: result.myTeams,
        otherTeams: result.otherTeams,
        managerTeams: result.managerTeams,
        data: result.recommendations,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async confirm(req: AuthRequest, res: Response): Promise<void> {
    try {
      const assignedById = req.user?._id;
      const { taskId, assigneeId, wasSmartRecommended, recommendationScore, recommendationExplanation, reason } = req.body;

      const task = await SmartAssignService.confirmAssignment({
        taskId,
        assigneeId,
        assignedById: assignedById!,
        wasSmartRecommended: !!wasSmartRecommended,
        recommendationScore,
        recommendationExplanation,
        reason,
        requestOrigin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
      });

      res.status(200).json({ success: true, message: 'Assignment confirmed successfully', data: task });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

