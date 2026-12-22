import mongoose from 'mongoose';
import { User, IUser } from '../models/User.js';
import { Task, ITask } from '../models/Task.js';
import { Timesheet } from '../models/Timesheet.js';
import { Organization } from '../models/Organization.js';
import { Leave } from '../models/Leave.js';
import { Holiday } from '../models/Holiday.js';
import { WorkingSchedule } from '../models/WorkingSchedule.js';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Department } from '../models/Department.js';
import { Centre } from '../models/Centre.js';
import {
  CapacityService,
  DailyCapacityBreakdown,
  TaskDailyAllocation,
  buildTaskDailyAllocation,
  formatLocalDate,
} from './capacity.service.js';
import { ENV } from '../config/env.js';
import { computeStageSummary, StageSummary } from '../utils/taskStages.js';

export type WorkloadLevel = 'underutilized' | 'balanced' | 'near_capacity' | 'overloaded';

export interface EmployeeTeamPlacement {
  teamId: string;
  teamName: string;
  roleInTeam: string;
  allocationPercentage: number;
}

export interface EmployeeTaskStageDetail {
  _id: string;
  key: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string;
  projectId?: string;
  projectName?: string;
  projectKey?: string;
  teamName?: string;
  estimatedHours: number;
  remainingHours: number;
  actualHours: number;
  assignmentRole: 'Primary Assignee' | 'Stage Owner' | 'Primary & Stage Owner';
  currentStage: {
    order: number;
    title: string;
    status: string;
    stakeholderRole?: string;
    assignedToEmployee: boolean;
  } | null;
  employeeStages: {
    order: number;
    title: string;
    status: string;
    stakeholderRole?: string;
  }[];
  stageSummary: StageSummary;
}

export interface EmployeeWorkloadSummary {
  employee: {
    _id: string;
    fullName: string;
    email: string;
    title: string;
    role: string;
    avatar?: string;
    departmentId?: string;
    departmentName?: string;
    centreId?: string;
    centreName?: string;
    centreLocation?: string;
    teams: EmployeeTeamPlacement[];
  };
  metrics: {
    totalAssignedTasks: number;
    activeTasks: number;
    completedTasks: number;
    overdueTasks: number;
    estimatedHours: number;
    remainingHours: number;
    actualLoggedHours: number;
    scheduledHours: number;
    leaveHours: number;
    holidayHours: number;
    occupiedHours: number;
    freeHours: number;
    availableCapacityHours: number;
    utilizationPercentage: number;
    totalAllocationPercentage: number;
    workloadLevel: WorkloadLevel;
  };
  tasks: EmployeeTaskStageDetail[];
  period: {
    startDate: string;
    endDate: string;
  };
}

export interface HeatmapEmployeeRow {
  employeeId: string;
  employeeName: string;
  avatar?: string;
  title: string;
  departmentName?: string;
  weeklyAverageUtilization: number;
  workloadLevel: WorkloadLevel;
  cells: {
    date: string;
    dayOfWeek: number;
    scheduledHours: number;
    availableCapacityHours: number;
    plannedHours: number;
    utilizationPercentage: number;
    workloadLevel: WorkloadLevel;
    holiday?: string;
    leave?: string;
    tasksCount: number;
    tasks: {
      _id: string;
      title: string;
      key: string;
      priority: string;
      status: string;
      dueDate: string;
    }[];
  }[];
}

export interface TeamMemberWorkload {
  _id: string;
  fullName: string;
  email: string;
  title: string;
  avatar?: string;
  roleInTeam: string;
  allocationPercentage: number;
  assignedTasksCount: number;
  activeTasksCount: number;
  completedTasksCount: number;
  overdueTasksCount: number;
  estimatedHours: number;
  actualLoggedHours: number;
  utilizationPercentage: number;
  workloadLevel: WorkloadLevel;
}

export interface TeamWorkloadSummary {
  teamId: string;
  teamName: string;
  description?: string;
  departmentId: string;
  departmentName: string;
  centreId?: string;
  centreName?: string;
  lead?: {
    _id: string;
    fullName: string;
    email: string;
    avatar?: string;
    title?: string;
  };
  metrics: {
    memberCount: number;
    assignedTasksCount: number;
    activeTasksCount: number;
    completedTasksCount: number;
    overdueTasksCount: number;
    totalEstimatedHours: number;
    totalActualHours: number;
    totalCapacityHours: number;
    totalPlannedHours: number;
    averageUtilization: number;
    workloadLevel: WorkloadLevel;
    workloadDistribution: {
      underutilized: number;
      balanced: number;
      nearCapacity: number;
      overloaded: number;
    };
  };
  members: TeamMemberWorkload[];
}

export class WorkloadService {
  /**
   * Determine workload category based on utilization percentage and org thresholds
   */
  static categorizeWorkload(
    utilization: number,
    thresholds = {
      underutilizedMax: ENV.BALANCED_THRESHOLD_LOW - 1, // 69
      balancedMax: ENV.BALANCED_THRESHOLD_HIGH,        // 89
      nearCapacityMax: ENV.OVERLOAD_THRESHOLD,        // 100
    }
  ): WorkloadLevel {
    if (utilization <= thresholds.underutilizedMax) return 'underutilized';
    if (utilization <= thresholds.balancedMax) return 'balanced';
    if (utilization <= thresholds.nearCapacityMax) return 'near_capacity';
    return 'overloaded';
  }

  /**
   * Get single employee workload summary
   */
  static async getEmployeeWorkload(
    employeeId: string,
    startDateInput?: Date | string,
    endDateInput?: Date | string
  ): Promise<EmployeeWorkloadSummary> {
    const user = await User.findById(employeeId).populate('departmentId centreId').lean();
    if (!user) throw new Error(`User with ID ${employeeId} not found`);

    const now = new Date();
    // Default to current Mon-Sun work week so weekly utilization matches Team Workload
    const diffToMon = now.getDay() === 0 ? -6 : 1 - now.getDay();
    const defaultWeekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon, 0, 0, 0, 0);
    const defaultWeekEnd = new Date(
      defaultWeekStart.getFullYear(),
      defaultWeekStart.getMonth(),
      defaultWeekStart.getDate() + 6,
      23,
      59,
      59,
      999
    );

    const start = startDateInput ? new Date(startDateInput) : defaultWeekStart;
    const end = endDateInput ? new Date(endDateInput) : defaultWeekEnd;

    const [capacity, rawTasks, memberships, org] = await Promise.all([
      CapacityService.calculateCapacity(employeeId, start, end),
      Task.find({
        $or: [{ assignee: user._id }, { 'stages.assignee': user._id }],
      })
        .select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory')
        .populate('project', 'title key')
        .populate('team', 'name')
        .sort({ status: 1, dueDate: 1 })
        .lean(),
      TeamMembership.find({ userId: user._id, isActive: true }).populate('teamId', 'name').lean(),
      Organization.findById(user.organizationId).lean(),
    ]);

    const uidStr = user._id.toString();
    const primaryTasks = rawTasks.filter((t) => t.assignee?.toString() === uidStr);
    const activeStatusSet = new Set(['todo', 'in_progress', 'under_review', 'blocked']);
    const activeTasks = primaryTasks.filter((t) => activeStatusSet.has(t.status));
    const completedTasks = primaryTasks.filter((t) => t.status === 'completed');
    const overdueTasks = activeTasks.filter((t) => new Date(t.dueDate) < now);

    let totalEst = 0;
    let totalRem = 0;
    let totalAct = 0;

    for (const t of activeTasks) {
      totalEst += t.estimatedHours || 0;
      totalRem += t.remainingHours || 0;
      totalAct += t.actualHours || 0;
    }

    const thresholds = org?.workloadThresholds || {
      underutilizedMax: 69,
      balancedMax: 89,
      nearCapacityMax: 100,
    };

    const workloadLevel = this.categorizeWorkload(capacity.utilizationPercentage, thresholds);

    const teams: EmployeeTeamPlacement[] = memberships
      .filter((m) => Boolean(m.teamId))
      .map((m) => ({
        teamId: (m.teamId as any)._id?.toString() || m.teamId.toString(),
        teamName: (m.teamId as any).name || 'Assigned Team',
        roleInTeam: m.roleInTeam || 'member',
        allocationPercentage: m.allocationPercentage ?? 100,
      }));

    const totalAllocationPercentage = teams.reduce((sum, t) => sum + (t.allocationPercentage || 0), 0);

    // Sort active/in-flight tasks before completed/cancelled tasks
    const statusWeight = (status: string) => {
      if (status === 'in_progress') return 0;
      if (status === 'under_review') return 1;
      if (status === 'blocked') return 2;
      if (status === 'todo') return 3;
      if (status === 'backlog') return 4;
      return 5;
    };

    const sortedTasks = [...rawTasks].sort((a, b) => {
      const diff = statusWeight(a.status) - statusWeight(b.status);
      if (diff !== 0) return diff;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });

    const tasks: EmployeeTaskStageDetail[] = sortedTasks.map((t) => {
      const isPrimary = t.assignee?.toString() === uidStr;
      const orderedStages = Array.isArray(t.stages)
        ? [...t.stages].sort((a, b) => (a.order || 0) - (b.order || 0))
        : [];
      const ownedStages = orderedStages.filter((s) => s.assignee?.toString() === uidStr);
      const isStageOwner = ownedStages.length > 0;

      const assignmentRole: EmployeeTaskStageDetail['assignmentRole'] =
        isPrimary && isStageOwner
          ? 'Primary & Stage Owner'
          : isStageOwner
          ? 'Stage Owner'
          : 'Primary Assignee';

      const stageSummary = computeStageSummary(t.stages, t.status);

      const submittedStage = orderedStages.find((s) => s.status === 'submitted');
      const nextPendingStage = orderedStages.find((s) => s.status === 'pending');
      const lastStage = orderedStages.length > 0 ? orderedStages[orderedStages.length - 1] : null;
      const activeStage = submittedStage || nextPendingStage || lastStage;

      return {
        _id: t._id.toString(),
        key: t.key,
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate ? new Date(t.dueDate).toISOString() : '',
        projectId: (t.project as any)?._id?.toString(),
        projectName: (t.project as any)?.title,
        projectKey: (t.project as any)?.key,
        teamName: (t.team as any)?.name,
        estimatedHours: Math.round((t.estimatedHours || 0) * 10) / 10,
        remainingHours: Math.round((t.remainingHours || 0) * 10) / 10,
        actualHours: Math.round((t.actualHours || 0) * 10) / 10,
        assignmentRole,
        currentStage: activeStage
          ? {
              order: activeStage.order,
              title: activeStage.title,
              status: activeStage.status,
              stakeholderRole: activeStage.stakeholderRole,
              assignedToEmployee: activeStage.assignee?.toString() === uidStr,
            }
          : null,
        employeeStages: ownedStages.map((s) => ({
          order: s.order,
          title: s.title,
          status: s.status,
          stakeholderRole: s.stakeholderRole,
        })),
        stageSummary,
      };
    });

    const occupiedHours = Math.round(capacity.plannedHours * 10) / 10;
    const freeHours = Math.max(0, Math.round((capacity.availableCapacityHours - occupiedHours) * 10) / 10);

    return {
      employee: {
        _id: user._id.toString(),
        fullName: `${user.firstName} ${user.lastName}`,
        email: user.email,
        title: user.title,
        role: user.role,
        avatar: user.avatar,
        departmentId: (user.departmentId as any)?._id?.toString(),
        departmentName: (user.departmentId as any)?.name,
        centreId: (user.centreId as any)?._id?.toString(),
        centreName: (user.centreId as any)?.name,
        centreLocation: (user.centreId as any)?.location,
        teams,
      },
      metrics: {
        totalAssignedTasks: primaryTasks.length,
        activeTasks: activeTasks.length,
        completedTasks: completedTasks.length,
        overdueTasks: overdueTasks.length,
        estimatedHours: Math.round(totalEst * 10) / 10,
        remainingHours: Math.round(totalRem * 10) / 10,
        actualLoggedHours: Math.round(totalAct * 10) / 10,
        scheduledHours: capacity.scheduledHours,
        leaveHours: capacity.leaveHours,
        holidayHours: capacity.holidayHours,
        occupiedHours,
        freeHours,
        availableCapacityHours: capacity.availableCapacityHours,
        utilizationPercentage: capacity.utilizationPercentage,
        totalAllocationPercentage,
        workloadLevel,
      },
      tasks,
      period: {
        startDate: formatLocalDate(start),
        endDate: formatLocalDate(end),
      },
    };
  }

  /**
   * Get team, department or organization-wide workload heatmap
   */
  static async getWorkloadHeatmap(options: {
    organizationId: string;
    departmentId?: string;
    teamId?: string;
    centreId?: string;
    userIds?: string[];
    days?: number;
    startDate?: Date | string;
    endDate?: Date | string;
  }): Promise<{
    rows: HeatmapEmployeeRow[];
    summary: {
      totalEmployees: number;
      averageUtilization: number;
      underutilizedCount: number;
      balancedCount: number;
      nearCapacityCount: number;
      overloadedCount: number;
      daysCount: number;
      startDate: string;
      endDate: string;
    };
  }> {
    const query: any = { organizationId: options.organizationId, isActive: true };
    if (options.departmentId) query.departmentId = options.departmentId;
    if (options.centreId) query.centreId = options.centreId;
    if (Array.isArray(options.userIds) && options.userIds.length > 0) {
      query._id = { $in: options.userIds };
    }

    const users = await User.find(query).populate('departmentId').lean();
    const userIds = users.map((u) => u._id);

    const parseDateInput = (val: Date | string): Date => {
      if (val instanceof Date) return new Date(val.getFullYear(), val.getMonth(), val.getDate());
      const str = String(val).trim();
      const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
      if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
      const d = new Date(str);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    };

    const now = new Date();
    const dayWindow = Math.min(60, Math.max(1, Number(options.days) || 14));
    const start = options.startDate
      ? parseDateInput(options.startDate)
      : new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = options.endDate
      ? parseDateInput(options.endDate)
      : new Date(start.getFullYear(), start.getMonth(), start.getDate() + (dayWindow - 1));

    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);

    // High-performance batch queries: fetch all supporting documents in a single parallel roundtrip
    const [org, customSchedules, approvedLeaves, holidays, activeTasks] = await Promise.all([
      Organization.findById(options.organizationId).lean(),
      WorkingSchedule.find({
        $or: [
          { employeeId: { $in: userIds } },
          { organizationId: options.organizationId, employeeId: null },
        ],
      }).lean(),
      Leave.find({
        employeeId: { $in: userIds },
        status: 'approved',
        startDate: { $lte: end },
        endDate: { $gte: start },
      }).lean(),
      Holiday.find({
        organizationId: options.organizationId,
        date: { $gte: start, $lte: end },
      }).lean(),
      Task.find({
        assignee: { $in: userIds },
        status: { $in: ['todo', 'in_progress', 'under_review', 'blocked'] },
        startDate: { $lte: end },
      })
        .select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory')
        .lean(),
    ]);

    const thresholds = org?.workloadThresholds || {
      underutilizedMax: 69,
      balancedMax: 89,
      nearCapacityMax: 100,
    };

    // Pre-index schedules, leaves, and tasks in memory maps
    const orgDefaultSchedule = customSchedules.find((s) => !s.employeeId);
    const scheduleByEmp = new Map<string, any>();
    for (const s of customSchedules) {
      if (s.employeeId) scheduleByEmp.set(s.employeeId.toString(), s);
    }

    const leavesByEmp = new Map<string, any[]>();
    for (const l of approvedLeaves) {
      const eId = l.employeeId.toString();
      if (!leavesByEmp.has(eId)) leavesByEmp.set(eId, []);
      leavesByEmp.get(eId)!.push(l);
    }

    const tasksByEmp = new Map<string, any[]>();
    for (const t of activeTasks) {
      const eId = t.assignee?.toString();
      if (eId) {
        if (!tasksByEmp.has(eId)) tasksByEmp.set(eId, []);
        tasksByEmp.get(eId)!.push(t);
      }
    }

    // Precalculate day date array using local calendar dates
    const dayDates: { dateStr: string; dateObj: Date; dayOfWeek: number }[] = [];
    const curDate = new Date(start);
    while (curDate <= end) {
      dayDates.push({
        dateStr: formatLocalDate(curDate),
        dateObj: new Date(curDate),
        dayOfWeek: curDate.getDay(),
      });
      curDate.setDate(curDate.getDate() + 1);
    }

    const rows: HeatmapEmployeeRow[] = [];
    let underutilizedCount = 0;
    let balancedCount = 0;
    let nearCapacityCount = 0;
    let overloadedCount = 0;
    let sumUtil = 0;

    for (const u of users) {
      const uIdStr = u._id.toString();
      const userSchedule = scheduleByEmp.get(uIdStr) || orgDefaultSchedule;
      const dailyHours =
        userSchedule?.dailyHours ||
        u.workingHoursPerDay ||
        org?.workingSchedule?.standardDailyHours ||
        ENV.STANDARD_DAILY_HOURS;
      const defaultWorkDays = org?.workingSchedule?.workDays?.length
        ? org.workingSchedule.workDays
        : [1, 2, 3, 4, 5, 6];
      const workingDaysSet = new Set<number>(userSchedule?.workingDays || defaultWorkDays);

      const userLeaves = leavesByEmp.get(uIdStr) || [];
      const userTasks = tasksByEmp.get(uIdStr) || [];
      const userHolidayDates = new Set<string>();
      for (const h of holidays) {
        if (!h.centreId || (u.centreId && h.centreId.toString() === u.centreId.toString())) {
          userHolidayDates.add(formatLocalDate(h.date));
        }
      }
      const userTaskAllocations = userTasks
        .map((t) => buildTaskDailyAllocation(t, start, workingDaysSet, userHolidayDates, dailyHours))
        .filter((a): a is TaskDailyAllocation => a !== null);

      // Calculate cells in memory
      let totalAvailableHours = 0;
      let totalPlannedHours = 0;

      const cells = dayDates.map((day) => {
        const isWorkingDay = workingDaysSet.has(day.dayOfWeek);
        const scheduledHours = isWorkingDay ? dailyHours : 0;

        // Check holiday
        const dayHoliday = holidays.find((h) => {
          const hStr = formatLocalDate(h.date);
          if (hStr !== day.dateStr) return false;
          return !h.centreId || (u.centreId && h.centreId.toString() === u.centreId.toString());
        });

        const holidayHours = dayHoliday ? scheduledHours : 0;

        // Check approved leave
        let leaveHours = 0;
        let leaveType: string | undefined = undefined;

        if (!dayHoliday && isWorkingDay) {
          const dayLeave = userLeaves.find((l) => {
            const lStart = new Date(l.startDate);
            lStart.setHours(0, 0, 0, 0);
            const lEnd = new Date(l.endDate);
            lEnd.setHours(23, 59, 59, 999);
            return day.dateObj >= lStart && day.dateObj <= lEnd;
          });

          if (dayLeave) {
            leaveType = dayLeave.leaveType;
            // Approved WFH keeps full working capacity; regular leave deducts scheduled hours
            leaveHours =
              dayLeave.leaveType === 'wfh'
                ? 0
                : dayLeave.isHalfDay
                ? scheduledHours / 2
                : scheduledHours;
          }
        }

        const availableCapacityHours = Math.max(0, scheduledHours - leaveHours - holidayHours);

        // Find active tasks allocated on this working day (excluding holidays & non-working days)
        const dayAllocations =
          isWorkingDay && !dayHoliday
            ? userTaskAllocations.filter(
                (alloc) => day.dateObj >= alloc.effStart && day.dateObj <= alloc.effEnd
              )
            : [];
        const dayTasks = dayAllocations.map((a) => a.task);

        let plannedTaskHours = 0;
        for (const alloc of dayAllocations) {
          plannedTaskHours += Math.round(alloc.perWorkDayHours * 10) / 10;
        }
        plannedTaskHours = Math.round(plannedTaskHours * 10) / 10;

        totalAvailableHours += availableCapacityHours;
        totalPlannedHours += plannedTaskHours;

        const cellUtil = availableCapacityHours > 0
          ? Math.round((plannedTaskHours / availableCapacityHours) * 100)
          : (leaveHours > 0 && plannedTaskHours > 0 ? 100 : 0);

        const cellLevel = this.categorizeWorkload(cellUtil, thresholds);

        return {
          date: day.dateStr,
          dayOfWeek: day.dayOfWeek,
          scheduledHours,
          availableCapacityHours,
          plannedHours: plannedTaskHours,
          utilizationPercentage: cellUtil,
          workloadLevel: cellLevel,
          holiday: dayHoliday?.name,
          leave: leaveType,
          tasksCount: dayTasks.length,
          tasks: dayTasks.map((t) => ({
            _id: t._id.toString(),
            title: t.title,
            key: t.key,
            priority: t.priority,
            status: t.status,
            dueDate: formatLocalDate(t.dueDate),
          })),
        };
      });

      const avgUtil = totalAvailableHours > 0
        ? Math.round((totalPlannedHours / totalAvailableHours) * 100)
        : 0;

      const userLevel = this.categorizeWorkload(avgUtil, thresholds);
      if (userLevel === 'underutilized') underutilizedCount++;
      else if (userLevel === 'balanced') balancedCount++;
      else if (userLevel === 'near_capacity') nearCapacityCount++;
      else if (userLevel === 'overloaded') overloadedCount++;

      sumUtil += avgUtil;

      rows.push({
        employeeId: u._id.toString(),
        employeeName: `${u.firstName} ${u.lastName}`,
        avatar: u.avatar,
        title: u.title,
        departmentName: (u.departmentId as any)?.name || 'General',
        weeklyAverageUtilization: avgUtil,
        workloadLevel: userLevel,
        cells,
      });
    }

    const totalEmployees = users.length;
    const averageUtilization = totalEmployees > 0 ? Math.round((sumUtil / totalEmployees) * 10) / 10 : 0;

    return {
      rows,
      summary: {
        totalEmployees,
        averageUtilization,
        underutilizedCount,
        balancedCount,
        nearCapacityCount,
        overloadedCount,
        daysCount: dayDates.length,
        startDate: formatLocalDate(start),
        endDate: formatLocalDate(end),
      },
    };
  }

  /**
   * Get comprehensive per-team workload and task counts across organization
   */
  static async getTeamsWorkload(options: {
    organizationId: string;
    departmentId?: string;
    centreId?: string;
    teamIds?: string[];
  }): Promise<TeamWorkloadSummary[]> {
    const query: any = { organizationId: options.organizationId, isActive: true };
    if (options.departmentId) query.departmentId = options.departmentId;
    if (options.centreId) query.centreId = options.centreId;
    if (Array.isArray(options.teamIds)) {
      query._id = { $in: options.teamIds };
    }

    const [teams, org] = await Promise.all([
      Team.find(query)
        .populate('departmentId', 'name')
        .populate('centreId', 'name location')
        .populate('leadId', 'firstName lastName email avatar title')
        .lean(),
      Organization.findById(options.organizationId).lean(),
    ]);

    const thresholds = org?.workloadThresholds || {
      underutilizedMax: 69,
      balancedMax: 89,
      nearCapacityMax: 100,
    };

    const teamIds = teams.map((t) => t._id);
    const memberships = await TeamMembership.find({ teamId: { $in: teamIds }, isActive: true })
      .populate('userId', 'firstName lastName email avatar title role departmentId centreId workingHoursPerDay')
      .lean();

    const allMemberUserIds = Array.from(
      new Set(memberships.map((m) => (m.userId as any)?._id?.toString()).filter(Boolean))
    );

    // Batch query: Fetch all lightweight task fields for teams and members
    const allRelevantTasks = await Task.find({
      $or: [{ team: { $in: teamIds } }, { assignee: { $in: allMemberUserIds } }],
    })
      .select('team assignee status dueDate estimatedHours actualHours remainingHours startDate')
      .lean();

    const now = new Date();
    const diffToMon = now.getDay() === 0 ? -6 : 1 - now.getDay();
    const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon, 0, 0, 0, 0);

    const endOfWeek = new Date(
      startOfWeek.getFullYear(),
      startOfWeek.getMonth(),
      startOfWeek.getDate() + 6,
      23,
      59,
      59,
      999
    );

    // Single batched heatmap computation instead of N separate per-user capacity DB roundtrips
    const heatmap = await this.getWorkloadHeatmap({
      organizationId: options.organizationId,
      departmentId: options.departmentId,
      centreId: options.centreId,
      userIds: allMemberUserIds,
      startDate: startOfWeek,
      endDate: endOfWeek,
    });
    const userCapCache = new Map<
      string,
      { availableCapacityHours: number; plannedHours: number; utilizationPercentage: number }
    >();
    for (const row of heatmap.rows) {
      const capHours = row.cells.reduce((s, c) => s + (c.availableCapacityHours || 0), 0);
      const planHours = row.cells.reduce((s, c) => s + (c.plannedHours || 0), 0);
      userCapCache.set(row.employeeId, {
        availableCapacityHours: Math.round(capHours * 10) / 10,
        plannedHours: Math.round(planHours * 10) / 10,
        utilizationPercentage: row.weeklyAverageUtilization,
      });
    }

    const teamSummaries: TeamWorkloadSummary[] = [];

    for (const team of teams) {
      const teamMemberships = memberships.filter((m) => m.teamId.toString() === team._id.toString());
      const memberUsers = teamMemberships.map((m) => m.userId as any).filter(Boolean);
      const memberUserIds = new Set(memberUsers.map((u) => u._id.toString()));

      // Filter in-memory from pre-fetched tasks (0 DB roundtrips)
      const teamTasks = allRelevantTasks.filter(
        (t) =>
          (t.team && t.team.toString() === team._id.toString()) ||
          (t.assignee && memberUserIds.has(t.assignee.toString()))
      );

      const assignedTasksCount = teamTasks.length;
      const activeTasks = teamTasks.filter((t) => ['todo', 'in_progress', 'under_review', 'blocked'].includes(t.status));
      const completedTasksCount = teamTasks.filter((t) => t.status === 'completed').length;
      const overdueTasksCount = activeTasks.filter((t) => new Date(t.dueDate) < now).length;

      let totalEst = 0;
      let totalAct = 0;
      for (const t of teamTasks) {
        totalEst += t.estimatedHours || 0;
        totalAct += t.actualHours || 0;
      }

      // Member-level metrics & capacity
      let totalCapacity = 0;
      let totalPlanned = 0;
      let underutilized = 0;
      let balanced = 0;
      let nearCapacity = 0;
      let overloaded = 0;

      const memberDetails: TeamMemberWorkload[] = [];

      for (const m of teamMemberships) {
        const u = m.userId as any;
        if (!u) continue;

        const uTasks = teamTasks.filter((t) => t.assignee?.toString() === u._id.toString());
        const uActive = uTasks.filter((t) => ['todo', 'in_progress', 'under_review', 'blocked'].includes(t.status));
        const uCompleted = uTasks.filter((t) => t.status === 'completed');
        const uOverdue = uActive.filter((t) => new Date(t.dueDate) < now);

        let uEst = 0;
        let uAct = 0;
        for (const t of uTasks) {
          uEst += t.estimatedHours || 0;
          uAct += t.actualHours || 0;
        }

        const cap = userCapCache.get(u._id.toString()) || {
          availableCapacityHours: Math.round(ENV.STANDARD_DAILY_HOURS * ENV.STANDARD_WEEKLY_DAYS * 10) / 10,
          plannedHours: uEst,
          utilizationPercentage: 0,
        };
        const level = this.categorizeWorkload(cap.utilizationPercentage, thresholds);

        totalCapacity += cap.availableCapacityHours;
        totalPlanned += cap.plannedHours;

        if (level === 'underutilized') underutilized++;
        else if (level === 'balanced') balanced++;
        else if (level === 'near_capacity') nearCapacity++;
        else if (level === 'overloaded') overloaded++;

        memberDetails.push({
          _id: u._id.toString(),
          fullName: `${u.firstName} ${u.lastName}`.trim(),
          email: u.email,
          title: u.title || 'Member',
          avatar: u.avatar,
          roleInTeam: m.roleInTeam,
          allocationPercentage: m.allocationPercentage,
          assignedTasksCount: uTasks.length,
          activeTasksCount: uActive.length,
          completedTasksCount: uCompleted.length,
          overdueTasksCount: uOverdue.length,
          estimatedHours: Math.round(uEst * 10) / 10,
          actualLoggedHours: Math.round(uAct * 10) / 10,
          utilizationPercentage: cap.utilizationPercentage,
          workloadLevel: level,
        });
      }

      const avgUtil = totalCapacity > 0 ? Math.round((totalPlanned / totalCapacity) * 100) : 0;
      const teamLevel = this.categorizeWorkload(avgUtil, thresholds);

      teamSummaries.push({
        teamId: team._id.toString(),
        teamName: team.name,
        description: team.description,
        departmentId: (team.departmentId as any)?._id?.toString() || team.departmentId?.toString(),
        departmentName: (team.departmentId as any)?.name || 'General',
        centreId: (team.centreId as any)?._id?.toString() || team.centreId?.toString(),
        centreName: (team.centreId as any)?.name,
        lead: team.leadId
          ? {
              _id: (team.leadId as any)._id.toString(),
              fullName: `${(team.leadId as any).firstName} ${(team.leadId as any).lastName}`.trim(),
              email: (team.leadId as any).email,
              avatar: (team.leadId as any).avatar,
              title: (team.leadId as any).title,
            }
          : undefined,
        metrics: {
          memberCount: memberDetails.length,
          assignedTasksCount,
          activeTasksCount: activeTasks.length,
          completedTasksCount,
          overdueTasksCount,
          totalEstimatedHours: Math.round(totalEst * 10) / 10,
          totalActualHours: Math.round(totalAct * 10) / 10,
          totalCapacityHours: totalCapacity,
          totalPlannedHours: totalPlanned,
          averageUtilization: avgUtil,
          workloadLevel: teamLevel,
          workloadDistribution: {
            underutilized,
            balanced,
            nearCapacity,
            overloaded,
          },
        },
        members: memberDetails,
      });
    }

    return teamSummaries;
  }

  /**
   * Get all active employees workload summaries across the organization
   */
  static async getAllEmployeesWorkload(options: {
    organizationId: string;
    departmentId?: string;
    centreId?: string;
    userIds?: string[];
    startDate?: Date | string;
    endDate?: Date | string;
  }): Promise<EmployeeWorkloadSummary[]> {
    const query: any = { organizationId: options.organizationId, isActive: true };
    if (options.departmentId) query.departmentId = options.departmentId;
    if (options.centreId) query.centreId = options.centreId;
    if (Array.isArray(options.userIds) && options.userIds.length > 0) {
      query._id = { $in: options.userIds };
    }

    const users = await User.find(query).select('_id').lean();
    return Promise.all(
      users.map((u) => this.getEmployeeWorkload(u._id.toString(), options.startDate, options.endDate))
    );
  }
}

