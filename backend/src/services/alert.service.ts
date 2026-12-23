import mongoose from 'mongoose';
import { User, IUser } from '../models/User.js';
import { Task, ITask } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { Department } from '../models/Department.js';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Notification } from '../models/Notification.js';
import { CapacityService } from './capacity.service.js';
import { WorkloadService, WorkloadLevel } from './workload.service.js';
import { NotificationService } from './notification.service.js';
import { memoryCache } from '../utils/cache.js';

export interface OverloadAlert {
  employeeId: string;
  fullName: string;
  email: string;
  avatar?: string;
  title: string;
  departmentName: string;
  managerId?: string;
  availableCapacityHours: number;
  plannedHours: number;
  utilizationPercentage: number;
  workloadLevel: WorkloadLevel;
  overloadHours: number;
  activeTasksCount: number;
  recommendation: string;
}

export interface DeadlineRiskTaskAlert {
  taskId: string;
  key: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string;
  hoursRemainingToDeadline: number;
  estimatedHours: number;
  actualHours: number;
  remainingHours: number;
  riskType: 'overdue' | 'approaching_48h' | 'blocked';
  riskSeverity: 'critical' | 'high' | 'medium';
  assignee?: {
    _id: string;
    fullName: string;
    email: string;
    avatar?: string;
  };
  departmentName?: string;
  projectName?: string;
  recommendation: string;
}

export interface AtRiskProjectAlert {
  projectId: string;
  title: string;
  key: string;
  status: string;
  departmentName: string;
  totalTasks: number;
  overdueTasksCount: number;
  blockedTasksCount: number;
  progressPercent: number;
  riskReason: string;
}

export interface AlertScanResult {
  summary: {
    totalAlerts: number;
    overloadedEmployeesCount: number;
    overdueTasksCount: number;
    approachingDeadlineTasksCount: number;
    blockedTasksCount: number;
    atRiskProjectsCount: number;
  };
  overloadedEmployees: OverloadAlert[];
  deadlineRiskTasks: DeadlineRiskTaskAlert[];
  atRiskProjects: AtRiskProjectAlert[];
  scannedAt: Date;
}

export class AlertService {
  /**
   * Run automated scan for overload, deadline risks, and blocked work across organization.
   * Dispatches notifications to managers and emits real-time WebSocket alerts.
   */
  static async scanAndGenerateAlerts(
    organizationId?: string,
    options: { emitNotifications?: boolean } = {}
  ): Promise<AlertScanResult> {
    const emitNotifications = options.emitNotifications !== false;
    const orgQuery: any = { isActive: true };
    if (organizationId) orgQuery.organizationId = organizationId;

    const [users, departments, allActiveAndProjectTasks, projects] = await Promise.all([
      User.find(orgQuery).select('-avatar').populate('departmentId', 'name managerId').lean(),
      Department.find(organizationId ? { organizationId, isActive: true } : { isActive: true }).lean(),
      Task.find({})
        .select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory')
        .populate('assignee', 'firstName lastName email departmentId')
        .populate('project', 'title key')
        .populate('department', 'name')
        .lean(),
      Project.find(organizationId ? { organizationId } : {}).populate('departmentId', 'name').lean(),
    ]);

    const tasks = allActiveAndProjectTasks.filter(
      (t) => t.status !== 'completed' && t.status !== 'cancelled'
    );

    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay() + 1);
    startOfWeek.setHours(0, 0, 0, 0);

    const endOfWeek = new Date(now);
    endOfWeek.setDate(now.getDate() - now.getDay() + 7);
    endOfWeek.setHours(23, 59, 59, 999);

    const deptMap = new Map(departments.map((d) => [d._id.toString(), d]));
    const tasksByAssignee = new Map<string, any[]>();
    const tasksByProject = new Map<string, any[]>();

    for (const t of allActiveAndProjectTasks) {
      const pId = (t.project as any)?._id?.toString() || t.project?.toString();
      if (pId) {
        if (!tasksByProject.has(pId)) tasksByProject.set(pId, []);
        tasksByProject.get(pId)!.push(t);
      }
      if (t.status !== 'completed' && t.status !== 'cancelled') {
        const aId = (t.assignee as any)?._id?.toString() || t.assignee?.toString();
        if (aId) {
          if (!tasksByAssignee.has(aId)) tasksByAssignee.set(aId, []);
          tasksByAssignee.get(aId)!.push(t);
        }
      }
    }

    // 1. Scan for Overloaded Employees using batched capacity query (4 DB queries total instead of N*6)
    const overloadedEmployees: OverloadAlert[] = [];
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const nonAdminUsers = users.filter((u) => u.role !== 'admin');

    const capacityMap = await CapacityService.calculateCapacityBatch({
      users: nonAdminUsers,
      organizationId,
      startDateInput: startOfWeek,
      endDateInput: endOfWeek,
      prefetchedActiveTasks: tasks,
    });

    const notifChecks: Promise<void>[] = [];

    for (const u of nonAdminUsers) {
      const cap = capacityMap.get(u._id.toString());
      if (!cap || cap.utilizationPercentage <= 100) continue;

      const uTasks = tasksByAssignee.get(u._id.toString()) || [];
      const overloadHours = Math.max(0, Math.round((cap.plannedHours - cap.availableCapacityHours) * 10) / 10);
      const dept = u.departmentId
        ? deptMap.get((u.departmentId as any)._id?.toString() || u.departmentId.toString())
        : undefined;
      const managerId = dept?.managerId?.toString();

      const alertItem: OverloadAlert = {
        employeeId: u._id.toString(),
        fullName: `${u.firstName} ${u.lastName}`.trim(),
        email: u.email,
        title: u.title || 'Team Member',
        departmentName: dept?.name || 'General',
        managerId,
        availableCapacityHours: cap.availableCapacityHours,
        plannedHours: cap.plannedHours,
        utilizationPercentage: cap.utilizationPercentage,
        workloadLevel: 'overloaded',
        overloadHours,
        activeTasksCount: uTasks.length,
        recommendation: `Reassign ${overloadHours}h of workload to prevent burnout and missed commitments.`,
      };

      overloadedEmployees.push(alertItem);

      if (emitNotifications) {
        const recipient = managerId || u._id.toString();
        notifChecks.push(
          (async () => {
            const existingNotif = await Notification.findOne({
              recipientId: recipient,
              type: 'over_capacity',
              'metadata.employeeId': u._id.toString(),
              createdAt: { $gte: oneDayAgo },
            });

            if (!existingNotif) {
              await NotificationService.createNotification({
                recipientId: recipient,
                type: 'over_capacity',
                title: `Workload Alert: ${alertItem.fullName} is at ${cap.utilizationPercentage}% Capacity`,
                message: `${alertItem.fullName} has ${cap.plannedHours}h committed against ${cap.availableCapacityHours}h available. Over capacity by ${overloadHours}h.`,
                entityId: u._id.toString(),
                entityType: 'workload',
                metadata: {
                  employeeId: u._id.toString(),
                  utilization: cap.utilizationPercentage,
                  overloadHours,
                },
              });
            }
          })()
        );
      }
    }

    // 2. Scan for Deadline Risk Tasks
    const deadlineRiskTasks: DeadlineRiskTaskAlert[] = [];
    const in48Hours = new Date(Date.now() + 48 * 60 * 60 * 1000);

    for (const t of tasks) {
      const dueDate = new Date(t.dueDate);
      const isOverdue = dueDate < now;
      const isApproaching = !isOverdue && dueDate <= in48Hours;
      const isBlocked = t.status === 'blocked';

      if (!isOverdue && !isApproaching && !isBlocked) continue;

      let riskType: 'overdue' | 'approaching_48h' | 'blocked' = 'approaching_48h';
      let riskSeverity: 'critical' | 'high' | 'medium' = 'medium';

      if (isOverdue) {
        riskType = 'overdue';
        riskSeverity = 'critical';
      } else if (isBlocked) {
        riskType = 'blocked';
        riskSeverity = 'high';
      } else if (isApproaching) {
        riskType = 'approaching_48h';
        riskSeverity = t.priority === 'critical' || t.priority === 'high' ? 'critical' : 'high';
      }

      const hoursRemainingToDeadline = Math.round((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60));
      const assigneeObj = t.assignee as any;

      const riskItem: DeadlineRiskTaskAlert = {
        taskId: t._id.toString(),
        key: t.key,
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: dueDate.toISOString(),
        hoursRemainingToDeadline,
        estimatedHours: t.estimatedHours || 0,
        actualHours: t.actualHours || 0,
        remainingHours: t.remainingHours ?? t.estimatedHours ?? 0,
        riskType,
        riskSeverity,
        assignee: assigneeObj
          ? {
              _id: assigneeObj._id.toString(),
              fullName: `${assigneeObj.firstName} ${assigneeObj.lastName}`.trim(),
              email: assigneeObj.email,
            }
          : undefined,
        departmentName: (t.department as any)?.name,
        projectName: (t.project as any)?.title,
        recommendation: isOverdue
          ? 'Immediately expedite, increase staffing, or reschedule with stakeholder alignment.'
          : isBlocked
          ? 'Resolve external blocker dependency to unblock critical path.'
          : 'Review completion progress to ensure delivery before upcoming deadline window.',
      };

      deadlineRiskTasks.push(riskItem);

      if (emitNotifications && assigneeObj?._id) {
        notifChecks.push(
          (async () => {
            const existingTaskNotif = await Notification.findOne({
              recipientId: assigneeObj._id,
              type: 'deadline_risk',
              entityId: t._id,
              createdAt: { $gte: oneDayAgo },
            });

            if (!existingTaskNotif) {
              await NotificationService.createNotification({
                recipientId: assigneeObj._id.toString(),
                type: 'deadline_risk',
                title: isOverdue
                  ? `Task Overdue: ${t.key} - ${t.title}`
                  : `Upcoming Deadline: ${t.key} due in ${hoursRemainingToDeadline}h`,
                message: `Task "${t.title}" is ${riskType.replace('_', ' ')}. Please review progress or request help.`,
                entityId: t._id.toString(),
                entityType: 'task',
                metadata: { taskId: t._id.toString(), riskType, dueDate: t.dueDate },
              });
            }
          })()
        );
      }
    }

    if (notifChecks.length > 0) {
      await Promise.all(notifChecks);
    }

    // 3. Scan for Projects At Risk (in-memory lookup, no per-project DB query)
    const atRiskProjects: AtRiskProjectAlert[] = [];
    for (const p of projects) {
      const pTasks = tasksByProject.get(p._id.toString()) || [];
      const pOverdue = pTasks.filter((t) => t.status !== 'completed' && new Date(t.dueDate) < now).length;
      const pBlocked = pTasks.filter((t) => t.status === 'blocked').length;
      const pCompleted = pTasks.filter((t) => t.status === 'completed').length;
      const progressPercent = pTasks.length > 0 ? Math.round((pCompleted / pTasks.length) * 100) : 0;

      const isRisk = p.status === 'at_risk' || pOverdue >= 2 || (pTasks.length > 0 && pOverdue / pTasks.length > 0.2);

      if (isRisk) {
        atRiskProjects.push({
          projectId: p._id.toString(),
          title: p.title,
          key: p.key,
          status: p.status,
          departmentName: (p.departmentId as any)?.name || 'General',
          totalTasks: pTasks.length,
          overdueTasksCount: pOverdue,
          blockedTasksCount: pBlocked,
          progressPercent,
          riskReason:
            pOverdue >= 2
              ? `${pOverdue} tasks past deadline without completion.`
              : pBlocked > 0
              ? `${pBlocked} tasks actively blocked by dependencies.`
              : 'Project marked as at-risk by leadership.',
        });
      }
    }

    const overdueTasksCount = deadlineRiskTasks.filter((t) => t.riskType === 'overdue').length;
    const approachingDeadlineTasksCount = deadlineRiskTasks.filter((t) => t.riskType === 'approaching_48h').length;
    const blockedTasksCount = deadlineRiskTasks.filter((t) => t.riskType === 'blocked').length;

    const totalAlerts =
      overloadedEmployees.length + deadlineRiskTasks.length + atRiskProjects.length;

    if (emitNotifications) {
      NotificationService.broadcastToRoom('organization', 'alert:scan_completed', {
        totalAlerts,
        overloadedCount: overloadedEmployees.length,
        overdueCount: overdueTasksCount,
      });
    }

    const result: AlertScanResult = {
      summary: {
        totalAlerts,
        overloadedEmployeesCount: overloadedEmployees.length,
        overdueTasksCount,
        approachingDeadlineTasksCount,
        blockedTasksCount,
        atRiskProjectsCount: atRiskProjects.length,
      },
      overloadedEmployees,
      deadlineRiskTasks,
      atRiskProjects,
      scannedAt: new Date(),
    };

    if (organizationId) {
      memoryCache.set(`alerts:summary:${organizationId}`, result, 20);
    }

    return result;
  }

  /**
   * Fast read-only query of active alerts for dashboard view (20s cache, zero notification writes)
   */
  static async getAtRiskSummary(organizationId: string): Promise<AlertScanResult> {
    const cacheKey = `alerts:summary:${organizationId}`;
    const cached = memoryCache.get<AlertScanResult>(cacheKey);
    if (cached) return cached;

    return this.scanAndGenerateAlerts(organizationId, { emitNotifications: false });
  }
}
