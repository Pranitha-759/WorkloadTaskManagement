import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { TimesheetService } from '../services/timesheet.service.js';
import { Timesheet } from '../models/Timesheet.js';
import { memoryCache } from '../utils/cache.js';
import { getLeadTeamScope } from '../utils/leadScope.js';

export class TimesheetController {
  static async getTimesheets(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { employeeId, projectId, taskId, status, startDate, endDate, page, limit } = req.query;

      // Restrict regular employees to own timesheets; restrict Team Leads to their own team
      let targetEmployeeId = employeeId as string;
      let targetEmployeeIds: string[] | undefined;
      if (req.user?.role === 'employee') {
        targetEmployeeId = req.user._id;
      } else if (req.user?.role === 'lead') {
        const leadScope = await getLeadTeamScope(
          req.user._id,
          req.user.organizationId,
          req.user.departmentId?.toString()
        );
        targetEmployeeIds = leadScope.memberUserIds;
      }

      const result = await TimesheetService.getTimesheets({
        employeeId: targetEmployeeId,
        employeeIds: targetEmployeeIds,
        projectId: projectId as string,
        taskId: taskId as string,
        status: status as any,
        startDate: startDate as string,
        endDate: endDate as string,
        page: page ? parseInt(page as string, 10) : 1,
        limit: limit ? parseInt(limit as string, 10) : 50,
      });

      res.status(200).json({ success: true, count: result.entries.length, total: result.total, data: result.entries });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async logTime(req: AuthRequest, res: Response): Promise<void> {
    try {
      const employeeId = req.user?._id;
      const entry = await TimesheetService.logTime({
        employeeId: employeeId!,
        skipAssigneeCheck: req.user?.role === 'visitor' || req.user?.role === 'admin',
        ...req.body,
      });
      memoryCache.flush();

      res.status(201).json({ success: true, message: 'Time logged successfully', data: entry });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async approveTimesheet(req: AuthRequest, res: Response): Promise<void> {
    try {
      const managerId = req.user?._id;
      const { comment, action } = req.body || {};
      const id = req.params.id as string;

      if (req.user?.role === 'lead') {
        const [entryDoc, leadScope] = await Promise.all([
          Timesheet.findById(id).select('employeeId').lean(),
          getLeadTeamScope(req.user._id, req.user.organizationId, req.user.departmentId?.toString()),
        ]);
        if (entryDoc && !leadScope.memberUserIds.includes(entryDoc.employeeId.toString())) {
          res.status(403).json({ success: false, message: 'Team Leads can only approve timesheets for their own team members.' });
          return;
        }
      }

      const entry = await TimesheetService.reviewTimesheet(id, managerId!, action || 'approved', comment);
      memoryCache.flush();
      res.status(200).json({ success: true, message: 'Timesheet approved', data: entry });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async rejectTimesheet(req: AuthRequest, res: Response): Promise<void> {
    try {
      const managerId = req.user?._id;
      const { comment, action } = req.body || {};
      const id = req.params.id as string;

      if (req.user?.role === 'lead') {
        const [entryDoc, leadScope] = await Promise.all([
          Timesheet.findById(id).select('employeeId').lean(),
          getLeadTeamScope(req.user._id, req.user.organizationId, req.user.departmentId?.toString()),
        ]);
        if (entryDoc && !leadScope.memberUserIds.includes(entryDoc.employeeId.toString())) {
          res.status(403).json({ success: false, message: 'Team Leads can only reject timesheets for their own team members.' });
          return;
        }
      }

      const entry = await TimesheetService.reviewTimesheet(id, managerId!, action || 'rejected', comment);
      memoryCache.flush();
      res.status(200).json({ success: true, message: 'Timesheet rejected', data: entry });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }
}
