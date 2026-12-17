import mongoose from 'mongoose';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';
import { Department } from '../models/Department.js';
import { Project } from '../models/Project.js';
import { Timesheet } from '../models/Timesheet.js';
import { CapacityService } from './capacity.service.js';
import { WorkloadService } from './workload.service.js';

export class ReportService {
  /**
   * Organization & Department Utilization Report using aggregation
   */
  static async getDepartmentUtilization(organizationId: string) {
    const orgId = new mongoose.Types.ObjectId(organizationId);

    const now = new Date();
    const mondayOffset = (now.getDay() + 6) % 7;
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
    const endOfWeek = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + 6);

    const [departments, activeUsers, heatmap] = await Promise.all([
      Department.find({ organizationId: orgId, isActive: true }).lean(),
      User.find({ organizationId: orgId, isActive: true }).select('_id departmentId').lean(),
      WorkloadService.getWorkloadHeatmap({
        organizationId,
        startDate: startOfWeek,
        endDate: endOfWeek,
      }),
    ]);

    const userDeptMap = new Map<string, string>();
    for (const u of activeUsers) {
      if (u.departmentId) userDeptMap.set(u._id.toString(), u.departmentId.toString());
    }

    const rowByEmpId = new Map(heatmap.rows.map((r) => [r.employeeId, r]));
    const results = [];

    for (const dept of departments) {
      const deptIdStr = dept._id.toString();
      const deptUsers = activeUsers.filter((u) => u.departmentId?.toString() === deptIdStr);
      let totalCapacity = 0;
      let totalPlanned = 0;
      let underutilized = 0;
      let balanced = 0;
      let nearCapacity = 0;
      let overloaded = 0;

      for (const u of deptUsers) {
        const row = rowByEmpId.get(u._id.toString());
        if (!row) continue;
        const empCap = row.cells.reduce((acc, c) => acc + (c.availableCapacityHours || 0), 0);
        const empPlan = row.cells.reduce((acc, c) => acc + (c.plannedHours || 0), 0);
        totalCapacity += empCap;
        totalPlanned += empPlan;

        if (row.workloadLevel === 'underutilized') underutilized++;
        else if (row.workloadLevel === 'balanced') balanced++;
        else if (row.workloadLevel === 'near_capacity') nearCapacity++;
        else if (row.workloadLevel === 'overloaded') overloaded++;
      }

      const avgUtil =
        totalCapacity > 0 ? Math.round((totalPlanned / totalCapacity) * 1000) / 10 : 0;

      results.push({
        departmentId: deptIdStr,
        departmentName: dept.name,
        employeeCount: deptUsers.length,
        totalCapacityHours: Math.round(totalCapacity * 10) / 10,
        totalPlannedHours: Math.round(totalPlanned * 10) / 10,
        averageUtilization: avgUtil,
        underutilizedCount: underutilized,
        balancedCount: balanced,
        nearCapacityCount: nearCapacity,
        overloadedCount: overloaded,
      });
    }

    return results;
  }

  /**
   * Estimated vs Actual Hours Comparison by Project
   */
  static async getEstimatedVsActualReport(organizationId: string) {
    const orgId = new mongoose.Types.ObjectId(organizationId);

    const projects = await Project.find({ organizationId: orgId })
      .populate('departmentId', 'name')
      .lean();

    const projectIds = projects.map((p) => p._id);
    const allTasks =
      projectIds.length > 0
        ? await Task.find({ project: { $in: projectIds } })
            .select('project estimatedHours actualHours status dueDate')
            .lean()
        : [];

    const tasksByProject = new Map<string, any[]>();
    for (const t of allTasks) {
      const pId = t.project?.toString();
      if (!pId) continue;
      if (!tasksByProject.has(pId)) tasksByProject.set(pId, []);
      tasksByProject.get(pId)!.push(t);
    }

    const reportData = [];
    const now = new Date();

    for (const p of projects) {
      const tasks = tasksByProject.get(p._id.toString()) || [];
      let estHours = 0;
      let actHours = 0;
      let completedCount = 0;
      let activeCount = 0;
      let overdueCount = 0;

      for (const t of tasks) {
        estHours += t.estimatedHours || 0;
        actHours += t.actualHours || 0;
        if (t.status === 'completed') completedCount++;
        else {
          activeCount++;
          if (new Date(t.dueDate) < now) overdueCount++;
        }
      }

      const varianceHours = Math.round((actHours - estHours) * 10) / 10;
      const variancePercent =
        estHours > 0 ? Math.round(((actHours - estHours) / estHours) * 1000) / 10 : 0;

      reportData.push({
        projectId: p._id.toString(),
        projectTitle: p.title,
        projectKey: p.key,
        departmentName: (p.departmentId as any)?.name || 'General',
        status: p.status,
        totalTasks: tasks.length,
        completedTasks: completedCount,
        activeTasks: activeCount,
        overdueTasks: overdueCount,
        estimatedHours: Math.round(estHours * 10) / 10,
        actualHours: Math.round(actHours * 10) / 10,
        varianceHours,
        variancePercent,
        progressPercent:
          tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0,
        isAtRisk: p.status === 'at_risk' || overdueCount > 2 || variancePercent > 20,
      });
    }

    return reportData;
  }

  /**
   * Task Completion Velocity & Trends (grouped by month or week)
   */
  static async getTaskCompletionTrends(organizationId: string) {
    const orgId = new mongoose.Types.ObjectId(organizationId);

    const trends = await Task.aggregate([
      {
        $lookup: {
          from: 'projects',
          localField: 'project',
          foreignField: '_id',
          as: 'proj',
        },
      },
      { $unwind: '$proj' },
      { $match: { 'proj.organizationId': orgId } },
      {
        $group: {
          _id: {
            year: { $year: '$createdAt' },
            month: { $month: '$createdAt' },
            status: '$status',
          },
          count: { $sum: 1 },
          totalEst: { $sum: '$estimatedHours' },
          totalAct: { $sum: '$actualHours' },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
    ]);

    return trends;
  }

  /**
   * Export report data as CSV format string
   */
  static generateCSV(headers: string[], rows: (string | number)[][]): string {
    const csvLines = [headers.join(',')];
    for (const r of rows) {
      const escaped = r.map((cell) => {
        const str = String(cell ?? '');
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      });
      csvLines.push(escaped.join(','));
    }
    return csvLines.join('\n');
  }
}

