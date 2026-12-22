import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { ReportService } from '../services/report.service.js';
import { WorkloadService } from '../services/workload.service.js';
import { AlertService } from '../services/alert.service.js';
import { Timesheet } from '../models/Timesheet.js';
import { memoryCache } from '../utils/cache.js';

export class ReportController {
  static async getDepartmentUtilization(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const cacheKey = `reports:utilization:${orgId}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }
      const data = await ReportService.getDepartmentUtilization(orgId!);
      const payload = { success: true, data };
      memoryCache.set(cacheKey, payload, 90);
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getEstimatedVsActual(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const cacheKey = `reports:projects:${orgId}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }
      const data = await ReportService.getEstimatedVsActualReport(orgId!);
      const payload = { success: true, data };
      memoryCache.set(cacheKey, payload, 90);
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getTaskCompletionTrends(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const cacheKey = `reports:trends:${orgId}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }
      const data = await ReportService.getTaskCompletionTrends(orgId!);
      const payload = { success: true, data };
      memoryCache.set(cacheKey, payload, 90);
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async exportReportCSV(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { type } = req.query; // 'utilization' | 'projects' | 'teams' | 'timesheets' | 'at-risk'

      if (type === 'projects') {
        const data = await ReportService.getEstimatedVsActualReport(orgId!);
        const headers = [
          'Project Title',
          'Key',
          'Department',
          'Status',
          'Total Tasks',
          'Completed',
          'Overdue',
          'Estimated Hours',
          'Actual Hours',
          'Variance (Hrs)',
          'Progress (%)',
        ];
        const rows = data.map((d) => [
          d.projectTitle,
          d.projectKey,
          d.departmentName,
          d.status,
          d.totalTasks,
          d.completedTasks,
          d.overdueTasks,
          d.estimatedHours,
          d.actualHours,
          d.varianceHours,
          `${d.progressPercent}%`,
        ]);
        const csv = ReportService.generateCSV(headers, rows);
        res.header('Content-Type', 'text/csv');
        res.attachment('worksphere_projects_variance_report.csv');
        res.send(csv);
        return;
      }

      if (type === 'teams') {
        const teamsData = await WorkloadService.getTeamsWorkload({ organizationId: orgId! });
        const headers = [
          'Team Name',
          'Department',
          'Branch / Centre',
          'Team Lead',
          'Members Count',
          'Assigned Tasks',
          'Active Tasks',
          'Completed Tasks',
          'Overdue Tasks',
          'Total Estimated (Hrs)',
          'Total Actual (Hrs)',
          'Total Capacity (Hrs)',
          'Avg Utilization (%)',
          'Workload Status',
        ];
        const rows = teamsData.map((t) => [
          t.teamName,
          t.departmentName,
          t.centreName || 'N/A',
          t.lead?.fullName || 'Unassigned',
          t.metrics.memberCount,
          t.metrics.assignedTasksCount,
          t.metrics.activeTasksCount,
          t.metrics.completedTasksCount,
          t.metrics.overdueTasksCount,
          t.metrics.totalEstimatedHours,
          t.metrics.totalActualHours,
          t.metrics.totalCapacityHours,
          `${t.metrics.averageUtilization}%`,
          t.metrics.workloadLevel.replace('_', ' ').toUpperCase(),
        ]);
        const csv = ReportService.generateCSV(headers, rows);
        res.header('Content-Type', 'text/csv');
        res.attachment('worksphere_teams_workload_report.csv');
        res.send(csv);
        return;
      }

      if (type === 'timesheets') {
        const timesheets = await Timesheet.find()
          .populate('employeeId', 'firstName lastName email departmentId')
          .populate('taskId', 'key title')
          .populate('projectId', 'title key')
          .populate('reviewedBy', 'firstName lastName')
          .sort({ date: -1 })
          .limit(1000)
          .lean();

        const headers = [
          'Date',
          'Employee Name',
          'Email',
          'Task Key',
          'Task Title',
          'Project',
          'Hours Logged',
          'Status',
          'Reviewed By',
          'Description',
        ];
        const rows = timesheets.map((ts: any) => [
          new Date(ts.date).toISOString().split('T')[0],
          ts.employeeId ? `${ts.employeeId.firstName} ${ts.employeeId.lastName}` : 'N/A',
          ts.employeeId?.email || 'N/A',
          ts.taskId?.key || 'N/A',
          ts.taskId?.title || 'N/A',
          ts.projectId?.title || 'N/A',
          ts.hours,
          ts.status.toUpperCase(),
          ts.reviewedBy ? `${ts.reviewedBy.firstName} ${ts.reviewedBy.lastName}` : 'Pending',
          ts.description || '',
        ]);
        const csv = ReportService.generateCSV(headers, rows);
        res.header('Content-Type', 'text/csv');
        res.attachment('worksphere_timesheets_audit_report.csv');
        res.send(csv);
        return;
      }

      if (type === 'at-risk') {
        const alertData = await AlertService.getAtRiskSummary(orgId!);
        const headers = [
          'Item Type',
          'Key / ID',
          'Title / Name',
          'Department',
          'Assignee / Owner',
          'Risk Type',
          'Risk Severity',
          'Hours Remaining / Overload',
          'Recommendation',
        ];
        const rows: (string | number)[][] = [];

        for (const o of alertData.overloadedEmployees) {
          rows.push([
            'Employee Overload',
            o.employeeId,
            o.fullName,
            o.departmentName,
            o.email,
            'OVERLOADED_CAPACITY',
            'CRITICAL',
            `+${o.overloadHours}h (${o.utilizationPercentage}%)`,
            o.recommendation,
          ]);
        }

        for (const t of alertData.deadlineRiskTasks) {
          rows.push([
            'Task Deadline Risk',
            t.key,
            t.title,
            t.departmentName || 'N/A',
            t.assignee?.fullName || 'Unassigned',
            t.riskType.toUpperCase(),
            t.riskSeverity.toUpperCase(),
            `${t.hoursRemainingToDeadline}h to due date`,
            t.recommendation,
          ]);
        }

        for (const p of alertData.atRiskProjects) {
          rows.push([
            'Project At Risk',
            p.key,
            p.title,
            p.departmentName,
            'Project Team',
            'PROJECT_AT_RISK',
            'HIGH',
            `${p.overdueTasksCount} overdue tasks`,
            p.riskReason,
          ]);
        }

        const csv = ReportService.generateCSV(headers, rows);
        res.header('Content-Type', 'text/csv');
        res.attachment('worksphere_at_risk_workload_report.csv');
        res.send(csv);
        return;
      }

      // Default to department utilization
      const data = await ReportService.getDepartmentUtilization(orgId!);
      const headers = [
        'Department Name',
        'Employee Count',
        'Total Capacity (Hrs)',
        'Total Planned (Hrs)',
        'Avg Utilization (%)',
        'Underutilized',
        'Balanced',
        'Near Capacity',
        'Overloaded',
      ];
      const rows = data.map((d) => [
        d.departmentName,
        d.employeeCount,
        d.totalCapacityHours,
        d.totalPlannedHours,
        `${d.averageUtilization}%`,
        d.underutilizedCount,
        d.balancedCount,
        d.nearCapacityCount,
        d.overloadedCount,
      ]);
      const csv = ReportService.generateCSV(headers, rows);
      res.header('Content-Type', 'text/csv');
      res.attachment('worksphere_utilization_report.csv');
      res.send(csv);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

