import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { WorkloadService } from '../services/workload.service.js';
import { memoryCache } from '../utils/cache.js';
import { getLeadTeamScope } from '../utils/leadScope.js';

export class WorkloadController {
  static async getHeatmap(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { departmentId, teamId, centreId, days, startDate, endDate } = req.query;
      const parsedDays = days ? Math.min(60, Math.max(1, parseInt(String(days), 10) || 14)) : undefined;

      const isLead = req.user?.role === 'lead';
      const leadScope = isLead
        ? await getLeadTeamScope(req.user!._id, orgId, req.user?.departmentId?.toString())
        : null;

      const cacheKey = `heatmap:${orgId}:${isLead ? `lead:${req.user?._id}` : ''}:${departmentId || ''}:${teamId || ''}:${centreId || ''}:${parsedDays || ''}:${startDate || ''}:${endDate || ''}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }

      const heatmap = await WorkloadService.getWorkloadHeatmap({
        organizationId: orgId!,
        departmentId: departmentId as string,
        teamId: teamId as string,
        centreId: centreId as string,
        userIds: leadScope?.memberUserIds,
        days: parsedDays,
        startDate: startDate as string,
        endDate: endDate as string,
      });

      const responseData = { success: true, data: heatmap };
      memoryCache.set(cacheKey, responseData, 60);
      res.status(200).json(responseData);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getEmployeeWorkload(req: AuthRequest, res: Response): Promise<void> {
    try {
      const employeeId = req.params.employeeId as string;
      const { startDate, endDate } = req.query;

      const workload = await WorkloadService.getEmployeeWorkload(
        employeeId,
        startDate as string,
        endDate as string
      );

      res.status(200).json({ success: true, data: workload });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getTeamsWorkload(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { departmentId, centreId } = req.query;

      const isLead = req.user?.role === 'lead';
      const leadScope = isLead
        ? await getLeadTeamScope(req.user!._id, orgId, req.user?.departmentId?.toString())
        : null;

      const cacheKey = `teams_workload:${orgId}:${isLead ? `lead:${req.user?._id}` : ''}:${departmentId || ''}:${centreId || ''}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }

      const teamsWorkload = await WorkloadService.getTeamsWorkload({
        organizationId: orgId!,
        departmentId: departmentId as string,
        centreId: centreId as string,
        teamIds: leadScope?.teamIds,
      });

      const responseData = { success: true, count: teamsWorkload.length, data: teamsWorkload };
      memoryCache.set(cacheKey, responseData, 60);
      res.status(200).json(responseData);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getAllEmployeesWorkload(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { departmentId, centreId, startDate, endDate } = req.query;
      const leadScope =
        req.user?.role === 'lead'
          ? await getLeadTeamScope(req.user!._id, orgId, req.user?.departmentId?.toString())
          : null;

      const employeesWorkload = await WorkloadService.getAllEmployeesWorkload({
        organizationId: orgId!,
        departmentId: departmentId as string,
        centreId: centreId as string,
        userIds: leadScope?.memberUserIds,
        startDate: startDate as string,
        endDate: endDate as string,
      });

      res.status(200).json({ success: true, count: employeesWorkload.length, data: employeesWorkload });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}
