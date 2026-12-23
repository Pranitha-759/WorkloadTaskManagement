import mongoose from 'mongoose';
import { ENV } from '../config/env.js';
import { User } from '../models/User.js';
import { Task } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { Department } from '../models/Department.js';
import { Skill } from '../models/Skill.js';
import { EmployeeSkill } from '../models/EmployeeSkill.js';
import { Leave } from '../models/Leave.js';
import { Holiday } from '../models/Holiday.js';
import { TaskAssignmentHistory } from '../models/TaskAssignmentHistory.js';
import { AiConversation, IAiConversation } from '../models/AiConversation.js';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { WorkloadService } from './workload.service.js';
import { CapacityService } from './capacity.service.js';
import { AlertService } from './alert.service.js';
import { SmartAssignService } from './smart-assign.service.js';
import { NotificationService } from './notification.service.js';
import { memoryCache } from '../utils/cache.js';
import { buildDefaultStagesForStatus, enrichTaskWithStages } from '../utils/taskStages.js';
import { resolveBestManagerForEmployee } from '../utils/roleSpecialization.js';

export type AiActionCardType =
  | 'rebalance'
  | 'task_estimation'
  | 'deadline_risk'
  | 'smart_assign'
  | 'task_detail';

export interface AiActionCard {
  type: AiActionCardType;
  title: string;
  description: string;
  data: Record<string, any>;
}

export interface AiAgentResponse {
  conversationId: string;
  reply: string;
  toolCalls?: Array<{
    name: string;
    args?: Record<string, any>;
    result?: Record<string, any>;
  }>;
  actionCards?: AiActionCard[];
  engine?: 'gemini_tools' | 'hybrid_fallback';
}

const GEMINI_PRIMARY_MODEL = 'gemini-flash-lite-latest';
const GEMINI_SECONDARY_MODEL = 'gemini-2.5-flash';
const ACTIVE_TASK_STATUSES = ['todo', 'in_progress', 'under_review', 'blocked'] as const;
const CAN_REASSIGN_ROLES = new Set(['admin', 'manager', 'lead', 'visitor']);

/**
 * Gemini Function Calling Declarations representing WorkSphere live tools.
 */
const GEMINI_TOOL_DECLARATIONS = [
  {
    name: 'getWorkforceOverview',
    description:
      'Get high-level live organization workforce health: total teams, team utilization %, overloaded staff count, overdue/approaching-48h/blocked task counts, and at-risk projects.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'getOverloadedStaff',
    description:
      'Get detailed list of all currently overloaded employees (>100% capacity) along with their active tasks, hours, due dates, and stage progress.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'getDeadlineRisks',
    description:
      'Get overdue tasks, tasks due within 48 hours, blocked tasks, and at-risk projects across the organization.',
    parameters: {
      type: 'OBJECT',
      properties: {},
    },
  },
  {
    name: 'inspectTaskStagesAndStakeholders',
    description:
      'Inspect step-level Task Stages (Done vs Pending), stage stakeholders/roles, and bottleneck steps. Use when user mentions a task key (e.g. WS-104), task title, QA/Developer/Reviewer stages, or pending steps.',
    parameters: {
      type: 'OBJECT',
      properties: {
        taskKey: {
          type: 'STRING',
          description: 'Optional exact task key such as WS-101 or WS-154.',
        },
        query: {
          type: 'STRING',
          description: 'Optional keyword in task title/description or pending stage title/role (e.g. QA, Testing, Authentication).',
        },
        stageStatus: {
          type: 'STRING',
          description: 'Optional filter: "pending" or "completed".',
        },
      },
    },
  },
  {
    name: 'getEmployeeWorkloadAndSchedule',
    description:
      'Inspect a specific employee (or the current user via "me") for utilization %, active primary tasks, task stages assigned to them, leaves, and 6-day/8.5h daily capacity breakdown.',
    parameters: {
      type: 'OBJECT',
      properties: {
        employeeQuery: {
          type: 'STRING',
          description: 'Employee first/full name or email, or "me" for the current user.',
        },
        daysAhead: {
          type: 'NUMBER',
          description: 'Number of days to inspect (default 7, max 30).',
        },
      },
    },
  },
  {
    name: 'findAvailableEmployees',
    description:
      'Find and rank employees who have available capacity headroom right now, optionally filtered by skill (e.g. React, Node.js, QA, DevOps, UI/UX) or department.',
    parameters: {
      type: 'OBJECT',
      properties: {
        skillName: {
          type: 'STRING',
          description: 'Optional required skill keyword to match against employee skill matrix.',
        },
        departmentName: {
          type: 'STRING',
          description: 'Optional department name filter.',
        },
        minHoursNeeded: {
          type: 'NUMBER',
          description: 'Minimum available hours needed (default 8.5).',
        },
        daysAhead: {
          type: 'NUMBER',
          description: 'Window in days (default 7).',
        },
      },
    },
  },
  {
    name: 'getLeavesAndHolidaysSummary',
    description:
      'Check who is currently on leave or has upcoming approved/pending leaves, plus upcoming public holidays affecting 6-day workweek capacity.',
    parameters: {
      type: 'OBJECT',
      properties: {
        daysAhead: {
          type: 'NUMBER',
          description: 'Days ahead to check (default 14).',
        },
      },
    },
  },
  {
    name: 'proposeWorkloadRebalance',
    description:
      'Generate a smart workload rebalance recommendation moving a task from an overloaded employee to the best-fit peer using the 4-factor scoring engine.',
    parameters: {
      type: 'OBJECT',
      properties: {
        taskKey: {
          type: 'STRING',
          description: 'Optional specific task key (e.g. WS-104) to rebalance.',
        },
        employeeQuery: {
          type: 'STRING',
          description: 'Optional overloaded employee name to offload work from.',
        },
      },
    },
  },
  {
    name: 'recommendAssigneeForTask',
    description:
      'Run the 4-factor Smart Assign algorithm (40% Skill, 35% Capacity, 15% Availability, 10% Priority) to recommend Top 3 assignees for an existing task key or described task.',
    parameters: {
      type: 'OBJECT',
      properties: {
        taskKey: {
          type: 'STRING',
          description: 'Optional existing task key (e.g. WS-112).',
        },
        title: {
          type: 'STRING',
          description: 'Task title or scope if no taskKey exists.',
        },
        estimatedHours: {
          type: 'NUMBER',
          description: 'Estimated task hours (default 8.5).',
        },
        priority: {
          type: 'STRING',
          description: 'low, medium, high, or critical.',
        },
        requiredSkills: {
          type: 'ARRAY',
          items: { type: 'STRING' },
          description: 'List of skill names if known.',
        },
      },
    },
  },
  {
    name: 'estimateTaskEffortAndSkills',
    description:
      'Break down a proposed feature or task into estimated hours, priority, matched database skills, and multi-stakeholder execution stages.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: {
          type: 'STRING',
          description: 'Concise task title.',
        },
        description: {
          type: 'STRING',
          description: 'Detailed scope or requirements text.',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'getOrganizationStructureAndManagers',
    description:
      'Get the full corporate reporting hierarchy: Overall Team Manager (Admin), all Managers, their Team Leads, direct reports, teams, and departments. Use this whenever asked who manages a team/department, who is a Team Lead, or about org structure.',
    parameters: {
      type: 'OBJECT',
      properties: {
        departmentOrTeamQuery: {
          type: 'STRING',
          description: 'Optional filter by department, manager, team lead, or team name (e.g. "Data Analytics", "QA", "Engineering").',
        },
      },
    },
  },
  {
    name: 'queryTasksAndProjects',
    description:
      'Search and filter live tasks and projects across the organization by status, priority, assignee, project, or keyword.',
    parameters: {
      type: 'OBJECT',
      properties: {
        status: {
          type: 'STRING',
          description: 'Optional filter: todo, in_progress, under_review, blocked, or completed.',
        },
        priority: {
          type: 'STRING',
          description: 'Optional filter: low, medium, high, or critical.',
        },
        search: {
          type: 'STRING',
          description: 'Optional search string matching task key or title.',
        },
        assigneeQuery: {
          type: 'STRING',
          description: 'Optional assignee name.',
        },
        projectQuery: {
          type: 'STRING',
          description: 'Optional project name.',
        },
        limit: {
          type: 'NUMBER',
          description: 'Maximum tasks to return (default 12, max 25).',
        },
      },
    },
  },
];

export class AiAgentService {
  /**
   * Invalidate workload/AI/dashboard caches after AI-triggered mutations.
   */
  private static invalidateOperationalCaches(): void {
    memoryCache.del('ai:');
    memoryCache.del('workload:');
    memoryCache.del('dashboard:');
    memoryCache.del('tasks:');
  }

  private static async getCachedAtRiskSummary(organizationId: string) {
    const cacheKey = `ai:risk:${organizationId}`;
    const cached = memoryCache.get<Awaited<ReturnType<typeof AlertService.getAtRiskSummary>>>(cacheKey);
    if (cached) return cached;

    const fresh = await AlertService.getAtRiskSummary(organizationId);
    memoryCache.set(cacheKey, fresh, 20);
    return fresh;
  }

  private static async getCachedTeamsWorkload(organizationId: string) {
    const cacheKey = `ai:teams:${organizationId}`;
    const cached = memoryCache.get<Awaited<ReturnType<typeof WorkloadService.getTeamsWorkload>>>(cacheKey);
    if (cached) return cached;

    const fresh = await WorkloadService.getTeamsWorkload({ organizationId });
    memoryCache.set(cacheKey, fresh, 20);
    return fresh;
  }

  /**
   * Tool 1: Query live workforce capacity and status (cached 20s + parallel)
   */
  static async getWorkforceOverview(organizationId: string) {
    const [alertData, teamsData] = await Promise.all([
      this.getCachedAtRiskSummary(organizationId),
      this.getCachedTeamsWorkload(organizationId),
    ]);

    return {
      totalTeams: teamsData.length,
      overloadedEmployeesCount: alertData.summary.overloadedEmployeesCount,
      overdueTasksCount: alertData.summary.overdueTasksCount,
      approachingDeadlineCount: alertData.summary.approachingDeadlineTasksCount,
      blockedTasksCount: alertData.summary.blockedTasksCount,
      atRiskProjectsCount: alertData.summary.atRiskProjectsCount,
      overloadedEmployees: alertData.overloadedEmployees.map((o) => ({
        employeeId: o.employeeId,
        fullName: o.fullName,
        department: o.departmentName,
        utilization: o.utilizationPercentage,
        overloadHours: o.overloadHours,
      })),
      teams: teamsData.map((t) => ({
        name: t.teamName,
        department: t.departmentName,
        membersCount: t.metrics.memberCount,
        assignedTasks: t.metrics.assignedTasksCount,
        activeTasks: t.metrics.activeTasksCount,
        overdueTasks: t.metrics.overdueTasksCount,
        averageUtilization: `${t.metrics.averageUtilization}%`,
        status: t.metrics.workloadLevel,
      })),
    };
  }

  /**
   * Tool 2: Find overloaded employees with their tasks (batched $in query, no N+1)
   */
  static async getOverloadedStaff(organizationId: string) {
    const alertData = await this.getCachedAtRiskSummary(organizationId);
    const overloaded = alertData.overloadedEmployees;
    if (overloaded.length === 0) return [];

    const empIds = overloaded.map((o) => new mongoose.Types.ObjectId(o.employeeId));
    const activeTasks = await Task.find({
      assignee: { $in: empIds },
      status: { $in: [...ACTIVE_TASK_STATUSES] },
    })
      .select('key title priority estimatedHours remainingHours dueDate status stages assignee')
      .lean();

    const tasksByEmp = new Map<string, any[]>();
    for (const t of activeTasks) {
      const aId = t.assignee?.toString();
      if (!aId) continue;
      const enriched = enrichTaskWithStages(t);
      if (!tasksByEmp.has(aId)) tasksByEmp.set(aId, []);
      tasksByEmp.get(aId)!.push({
        taskId: t._id.toString(),
        key: t.key,
        title: t.title,
        priority: t.priority,
        status: t.status,
        estimatedHours: t.estimatedHours,
        remainingHours: t.remainingHours,
        dueDate: t.dueDate,
        stageProgress: `${enriched.stageSummary.completedStages}/${enriched.stageSummary.totalStages} Done`,
        nextPendingStage: enriched.stageSummary.nextPendingStage,
      });
    }

    return overloaded.map((o) => ({
      ...o,
      tasks: tasksByEmp.get(o.employeeId) || [],
    }));
  }

  /**
   * Tool 3: Find deadline risks and overdue tasks (compact payload for fast LLM reasoning)
   */
  static async getDeadlineRisks(organizationId: string) {
    const alertData = await this.getCachedAtRiskSummary(organizationId);
    const compactTask = (t: any) => ({
      taskId: t.taskId,
      key: t.key,
      title: t.title,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
      hoursRemainingToDeadline: t.hoursRemainingToDeadline,
      assignee: t.assignee?.fullName || 'Unassigned',
      department: t.departmentName || 'General',
      project: t.projectName || 'Workspace',
    });

    const overdueAll = alertData.deadlineRiskTasks.filter((t) => t.riskType === 'overdue');
    const approachingAll = alertData.deadlineRiskTasks.filter((t) => t.riskType === 'approaching_48h');
    const blockedAll = alertData.deadlineRiskTasks.filter((t) => t.riskType === 'blocked');

    return {
      summary: {
        overdueCount: overdueAll.length,
        approaching48hCount: approachingAll.length,
        blockedCount: blockedAll.length,
        atRiskProjectsCount: alertData.atRiskProjects.length,
      },
      overdueTasks: overdueAll.slice(0, 10).map(compactTask),
      approachingDeadlineTasks: approachingAll.slice(0, 10).map(compactTask),
      blockedTasks: blockedAll.slice(0, 10).map(compactTask),
      atRiskProjects: alertData.atRiskProjects.slice(0, 8),
    };
  }

  /**
   * Tool 4: Inspect Task Stages (Done vs Pending) & Multi-Stakeholder Owners
   */
  static async inspectTaskStagesAndStakeholders(params: {
    organizationId: string;
    taskKey?: string;
    query?: string;
    stageStatus?: string;
  }) {
    const deptIds = await Department.find({ organizationId: params.organizationId }).distinct('_id');
    const filter: any = deptIds.length > 0 ? { department: { $in: deptIds } } : {};

    if (params.taskKey) {
      filter.key = { $regex: `^${params.taskKey.trim()}$`, $options: 'i' };
    } else if (params.query) {
      const q = params.query.trim();
      filter.$or = [
        { key: { $regex: q, $options: 'i' } },
        { title: { $regex: q, $options: 'i' } },
        { 'stages.title': { $regex: q, $options: 'i' } },
        { 'stages.stakeholderRole': { $regex: q, $options: 'i' } },
      ];
    } else {
      filter.status = { $in: [...ACTIVE_TASK_STATUSES] };
    }

    const rawTasks = await Task.find(filter)
      .select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory')
      .populate('assignee', 'firstName lastName title')
      .populate('stages.assignee', 'firstName lastName title')
      .populate('project', 'title key')
      .sort({ dueDate: 1 })
      .limit(params.taskKey ? 1 : 8)
      .lean();

    const formatted = rawTasks
      .map((t: any) => {
        const enriched = enrichTaskWithStages(t);
        const stages = (enriched.stages || []).map((s: any) => ({
          order: s.order,
          title: s.title,
          status: s.status,
          stakeholderRole: s.stakeholderRole || 'Contributor',
          stakeholderName: s.assignee
            ? `${s.assignee.firstName} ${s.assignee.lastName}`.trim()
            : enriched.assignee
            ? `${enriched.assignee.firstName} ${enriched.assignee.lastName}`.trim()
            : 'Unassigned',
        }));

        const filteredStages =
          params.stageStatus === 'pending' || params.stageStatus === 'completed'
            ? stages.filter((s: any) => s.status === params.stageStatus)
            : stages;

        return {
          taskId: t._id.toString(),
          key: t.key,
          title: t.title,
          project: t.project?.title || 'Workspace',
          status: t.status,
          priority: t.priority,
          dueDate: t.dueDate,
          primaryAssignee: enriched.assignee
            ? `${enriched.assignee.firstName} ${enriched.assignee.lastName}`.trim()
            : 'Unassigned',
          stageSummary: enriched.stageSummary,
          stages: filteredStages,
          taskUrl: `/dashboard/tasks/${t._id.toString()}`,
        };
      })
      .filter((t) => (params.stageStatus ? t.stages.length > 0 : true));

    return {
      matchedCount: formatted.length,
      tasks: formatted,
    };
  }

  /**
   * Tool 5: Inspect Individual Employee Workload, Stage Ownership, Leaves & 6-Day Schedule
   */
  static async getEmployeeWorkloadAndSchedule(params: {
    organizationId: string;
    requesterId: string;
    employeeQuery?: string;
    daysAhead?: number;
  }) {
    const days = Math.min(30, Math.max(1, Math.round(params.daysAhead || 7)));
    const q = (params.employeeQuery || '').trim();
    const isSelf = !q || /^(me|my|myself|current user)$/i.test(q);

    let targetUser: any = null;
    if (isSelf) {
      targetUser = await User.findById(params.requesterId).populate('departmentId', 'name').lean();
    } else {
      const users = await User.find({ organizationId: params.organizationId, isActive: true })
        .populate('departmentId', 'name')
        .lean();
      const lower = q.toLowerCase();
      targetUser =
        users.find((u) => `${u.firstName} ${u.lastName}`.toLowerCase() === lower) ||
        users.find((u) => `${u.firstName} ${u.lastName}`.toLowerCase().includes(lower)) ||
        users.find((u) => u.email.toLowerCase().includes(lower));
    }

    if (!targetUser) {
      return { found: false, message: `No active employee matching "${params.employeeQuery}" was found.` };
    }

    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + days - 1);
    end.setHours(23, 59, 59, 999);

    const [capacity, tasks, leaves] = await Promise.all([
      CapacityService.calculateCapacity(targetUser._id, start, end),
      Task.find({
        $or: [{ assignee: targetUser._id }, { 'stages.assignee': targetUser._id }],
        status: { $in: [...ACTIVE_TASK_STATUSES] },
      })
        .select('key title priority status estimatedHours remainingHours dueDate assignee stages')
        .lean(),
      Leave.find({
        employeeId: targetUser._id,
        status: { $in: ['approved', 'pending'] },
        endDate: { $gte: start },
        startDate: { $lte: end },
      })
        .sort({ startDate: 1 })
        .lean(),
    ]);

    const taskDetails = tasks.map((t: any) => {
      const enriched = enrichTaskWithStages(t);
      const ownedStages = (enriched.stages || [])
        .filter((s: any) => s.assignee?.toString() === targetUser._id.toString())
        .map((s: any) => ({ title: s.title, status: s.status, role: s.stakeholderRole }));

      return {
        taskId: t._id.toString(),
        key: t.key,
        title: t.title,
        priority: t.priority,
        status: t.status,
        remainingHours: t.remainingHours,
        dueDate: t.dueDate,
        stageProgress: `${enriched.stageSummary.completedStages}/${enriched.stageSummary.totalStages} Done`,
        lastCompletedStage: enriched.stageSummary.lastCompletedStage,
        nextPendingStage: enriched.stageSummary.nextPendingStage,
        stagesOwnedByEmployee: ownedStages,
      };
    });

    const band =
      capacity.utilizationPercentage > ENV.OVERLOAD_THRESHOLD
        ? 'overloaded'
        : capacity.utilizationPercentage >= ENV.NEAR_CAPACITY_THRESHOLD
        ? 'near_capacity'
        : capacity.utilizationPercentage >= ENV.BALANCED_THRESHOLD_LOW
        ? 'balanced'
        : 'underutilized';

    return {
      found: true,
      employee: {
        employeeId: targetUser._id.toString(),
        fullName: `${targetUser.firstName} ${targetUser.lastName}`.trim(),
        email: targetUser.email,
        title: targetUser.title,
        role: targetUser.role,
        department: (targetUser.departmentId as any)?.name || 'General',
      },
      periodDays: days,
      capacity: {
        totalWorkingDays: capacity.totalWorkingDays,
        scheduledHours: capacity.scheduledHours,
        holidayHours: capacity.holidayHours,
        leaveHours: capacity.leaveHours,
        availableCapacityHours: capacity.availableCapacityHours,
        plannedHours: capacity.plannedHours,
        headroomHours: Math.max(0, Math.round((capacity.availableCapacityHours - capacity.plannedHours) * 10) / 10),
        utilizationPercentage: capacity.utilizationPercentage,
        workloadLevel: band,
      },
      dailySchedule: capacity.dailyBreakdown.map((d) => ({
        date: d.date,
        scheduledHours: d.scheduledHours,
        availableHours: d.availableCapacityHours,
        plannedHours: d.plannedTaskHours,
        utilization: d.utilizationPercentage,
        holiday: d.holidayName,
        leave: d.leaveType,
      })),
      activeTasks: taskDetails,
      upcomingLeaves: leaves.map((l) => ({
        type: l.leaveType,
        status: l.status,
        startDate: l.startDate,
        endDate: l.endDate,
        totalDays: l.totalDays,
      })),
    };
  }

  /**
   * Tool 6: Find Available / Free Employees (optionally by Skill & Department)
   */
  static async findAvailableEmployees(params: {
    organizationId: string;
    skillName?: string;
    departmentName?: string;
    minHoursNeeded?: number;
    daysAhead?: number;
  }) {
    const days = Math.min(30, Math.max(1, Math.round(params.daysAhead || 7)));
    const minHours = params.minHoursNeeded ?? 8.5;

    let deptId: mongoose.Types.ObjectId | undefined;
    if (params.departmentName) {
      const dept = await Department.findOne({
        organizationId: params.organizationId,
        name: { $regex: params.departmentName.trim(), $options: 'i' },
      }).lean();
      if (dept) deptId = dept._id;
    }

    const userFilter: any = {
      organizationId: params.organizationId,
      isActive: true,
      role: { $in: ['employee', 'lead'] },
    };
    if (deptId) userFilter.departmentId = deptId;

    const employees = await User.find(userFilter).populate('departmentId', 'name').lean();
    if (employees.length === 0) return { candidates: [], note: 'No active staff matched department filter.' };

    const empIds = employees.map((e) => e._id);
    const empSkills = await EmployeeSkill.find({ employeeId: { $in: empIds } })
      .populate('skillId', 'name category')
      .lean();

    const skillMap = new Map<string, Array<{ name: string; proficiency: number }>>();
    for (const es of empSkills) {
      const eId = es.employeeId.toString();
      const sName = (es.skillId as any)?.name;
      if (!sName) continue;
      if (!skillMap.has(eId)) skillMap.set(eId, []);
      skillMap.get(eId)!.push({ name: sName, proficiency: es.proficiency });
    }

    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + days - 1);
    end.setHours(23, 59, 59, 999);

    const skillNeedle = params.skillName?.trim().toLowerCase();

    const evaluated = await Promise.all(
      employees.map(async (emp) => {
        const skills = skillMap.get(emp._id.toString()) || [];
        const matchedSkill = skillNeedle
          ? skills.find((s) => s.name.toLowerCase().includes(skillNeedle)) ||
            (emp.title?.toLowerCase().includes(skillNeedle)
              ? { name: emp.title, proficiency: 3 }
              : undefined)
          : undefined;

        if (skillNeedle && !matchedSkill) return null;

        const cap = await CapacityService.calculateCapacity(emp._id, start, end);
        const headroomHours = Math.round((cap.availableCapacityHours - cap.plannedHours) * 10) / 10;

        return {
          employeeId: emp._id.toString(),
          fullName: `${emp.firstName} ${emp.lastName}`.trim(),
          title: emp.title,
          department: (emp.departmentId as any)?.name || 'General',
          utilizationPercentage: cap.utilizationPercentage,
          availableCapacityHours: cap.availableCapacityHours,
          plannedHours: cap.plannedHours,
          headroomHours,
          meetsMinimumHours: headroomHours >= minHours,
          matchedSkill: matchedSkill || null,
          topSkills: skills.slice(0, 5),
        };
      })
    );

    const ranked = evaluated
      .filter((x): x is NonNullable<typeof x> => x !== null && x.headroomHours > 0)
      .sort((a, b) => {
        if (skillNeedle) {
          const profDiff = (b.matchedSkill?.proficiency || 0) - (a.matchedSkill?.proficiency || 0);
          if (profDiff !== 0) return profDiff;
        }
        return b.headroomHours - a.headroomHours;
      });

    return {
      windowDays: days,
      skillFilter: params.skillName || null,
      departmentFilter: params.departmentName || null,
      totalMatches: ranked.length,
      candidates: ranked.slice(0, 8),
    };
  }

  /**
   * Tool 7: Leaves & Holidays Schedule Summary
   */
  static async getLeavesAndHolidaysSummary(params: { organizationId: string; daysAhead?: number }) {
    const days = Math.min(60, Math.max(1, Math.round(params.daysAhead || 14)));
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + days);
    end.setHours(23, 59, 59, 999);

    const [leaves, holidays] = await Promise.all([
      Leave.find({
        organizationId: params.organizationId,
        status: { $in: ['approved', 'pending'] },
        endDate: { $gte: start },
        startDate: { $lte: end },
      })
        .populate('employeeId', 'firstName lastName title departmentId')
        .sort({ startDate: 1 })
        .limit(20)
        .lean(),
      Holiday.find({
        organizationId: params.organizationId,
        date: { $gte: start, $lte: end },
      })
        .sort({ date: 1 })
        .limit(10)
        .lean(),
    ]);

    return {
      windowDays: days,
      approvedLeaves: leaves
        .filter((l) => l.status === 'approved')
        .map((l: any) => ({
          employeeName: l.employeeId ? `${l.employeeId.firstName} ${l.employeeId.lastName}`.trim() : 'Employee',
          title: l.employeeId?.title || '',
          leaveType: l.leaveType,
          startDate: l.startDate,
          endDate: l.endDate,
          totalDays: l.totalDays,
          totalHours: l.totalHours,
        })),
      pendingLeaves: leaves
        .filter((l) => l.status === 'pending')
        .map((l: any) => ({
          leaveId: l._id.toString(),
          employeeName: l.employeeId ? `${l.employeeId.firstName} ${l.employeeId.lastName}`.trim() : 'Employee',
          leaveType: l.leaveType,
          startDate: l.startDate,
          endDate: l.endDate,
          totalDays: l.totalDays,
        })),
      upcomingHolidays: holidays.map((h) => ({
        name: h.name,
        date: h.date,
        isOrgWide: !h.centreId,
      })),
    };
  }

  /**
   * Tool 7b: Corporate hierarchy, Managers, Team Leads, Departments & Direct Reports
   */
  static async getOrganizationStructureAndManagers(params: {
    organizationId: string;
    departmentOrTeamQuery?: string;
  }) {
    const cacheKey = `ai:org-structure:${params.organizationId}`;
    let fullData = memoryCache.get<any>(cacheKey);

    if (!fullData) {
      const [users, departments, teams, memberships] = await Promise.all([
        User.find({ organizationId: params.organizationId, isActive: true })
          .select('firstName lastName email role title departmentId managerId centreId')
          .populate('departmentId', 'name')
          .lean(),
        Department.find({ organizationId: params.organizationId, isActive: true })
          .select('name managerId')
          .populate('managerId', 'firstName lastName title role')
          .lean(),
        Team.find({ organizationId: params.organizationId, isActive: true })
          .select('name departmentId leadId description')
          .populate('departmentId', 'name')
          .populate('leadId', 'firstName lastName email title role')
          .lean(),
        TeamMembership.find({ isActive: true }).select('userId teamId roleInTeam').lean(),
      ]);

      const overallAdmin = users.find((u: any) => u.role === 'admin');
      const managers = users.filter((u: any) => u.role === 'manager');
      const teamLeads = users.filter((u: any) => u.role === 'lead');

      const managerGroups = managers.map((mgr: any) => {
        const mgrId = mgr._id.toString();
        const subordinates = users.filter((u: any) => {
          if (['admin', 'manager'].includes(u.role)) return false;
          if (u.managerId && u.managerId.toString() === mgrId) return true;
          if (!u.managerId) {
            const best = resolveBestManagerForEmployee(u, managers);
            return best?._id?.toString() === mgrId;
          }
          return false;
        });

        const leadsUnderMgr = subordinates.filter((u: any) => u.role === 'lead');
        const membersUnderMgr = subordinates.filter((u: any) => u.role !== 'lead');

        return {
          managerId: mgrId,
          fullName: `${mgr.firstName} ${mgr.lastName}`.trim(),
          email: mgr.email,
          title: mgr.title,
          department: mgr.departmentId?.name || 'General',
          teamLeads: leadsUnderMgr.map((l: any) => ({
            id: l._id.toString(),
            fullName: `${l.firstName} ${l.lastName}`.trim(),
            email: l.email,
            title: l.title,
          })),
          totalMembers: subordinates.length,
          sampleMembers: membersUnderMgr.slice(0, 12).map((m: any) => ({
            id: m._id.toString(),
            fullName: `${m.firstName} ${m.lastName}`.trim(),
            title: m.title,
            role: m.role,
          })),
        };
      });

      const membershipsByTeam = new Map<string, number>();
      memberships.forEach((m: any) => {
        const tId = m.teamId?.toString();
        if (tId) membershipsByTeam.set(tId, (membershipsByTeam.get(tId) || 0) + 1);
      });

      fullData = {
        overallManager: overallAdmin
          ? {
              fullName: `${overallAdmin.firstName} ${overallAdmin.lastName}`.trim(),
              email: overallAdmin.email,
              title: overallAdmin.title,
              role: overallAdmin.role,
            }
          : null,
        totalActiveStaff: users.length,
        managersCount: managers.length,
        teamLeadsCount: teamLeads.length,
        managers: managerGroups,
        teamLeads: teamLeads.map((l: any) => ({
          id: l._id.toString(),
          fullName: `${l.firstName} ${l.lastName}`.trim(),
          email: l.email,
          title: l.title,
          department: l.departmentId?.name || 'General',
        })),
        departments: departments.map((d: any) => ({
          name: d.name,
          head: d.managerId ? `${d.managerId.firstName} ${d.managerId.lastName}`.trim() : null,
        })),
        teams: teams.map((t: any) => ({
          name: t.name,
          department: t.departmentId?.name || 'General',
          lead: t.leadId ? `${t.leadId.firstName} ${t.leadId.lastName}`.trim() : 'Unassigned',
          memberCount: membershipsByTeam.get(t._id.toString()) || 0,
        })),
      };

      memoryCache.set(cacheKey, fullData, 30);
    }

    const q = (params.departmentOrTeamQuery || '').trim().toLowerCase();
    if (!q) return fullData;

    const filteredManagers = fullData.managers.filter(
      (m: any) =>
        m.fullName.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.department.toLowerCase().includes(q) ||
        m.teamLeads.some((l: any) => l.fullName.toLowerCase().includes(q)) ||
        m.sampleMembers.some((mb: any) => mb.fullName.toLowerCase().includes(q) || mb.title.toLowerCase().includes(q))
    );

    const filteredTeams = fullData.teams.filter(
      (t: any) =>
        t.name.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q) ||
        t.lead.toLowerCase().includes(q)
    );

    return {
      ...fullData,
      query: params.departmentOrTeamQuery,
      managers: filteredManagers.length > 0 ? filteredManagers : fullData.managers,
      teams: filteredTeams.length > 0 ? filteredTeams : fullData.teams,
    };
  }

  /**
   * Tool 7c: Filtered live search across Tasks and Projects
   */
  static async queryTasksAndProjects(params: {
    organizationId: string;
    status?: string;
    priority?: string;
    search?: string;
    assigneeQuery?: string;
    projectQuery?: string;
    limit?: number;
  }) {
    const query: any = { organizationId: params.organizationId };
    if (params.status) query.status = params.status;
    if (params.priority) query.priority = params.priority;

    if (params.search && params.search.trim()) {
      const escaped = params.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { key: { $regex: escaped, $options: 'i' } },
        { title: { $regex: escaped, $options: 'i' } },
      ];
    }

    if (params.assigneeQuery && params.assigneeQuery.trim()) {
      const users = await User.find({
        organizationId: params.organizationId,
        isActive: true,
      })
        .select('_id firstName lastName')
        .lean();
      const aq = params.assigneeQuery.trim().toLowerCase();
      const matchedIds = users
        .filter((u: any) => `${u.firstName} ${u.lastName}`.toLowerCase().includes(aq))
        .map((u: any) => u._id);
      if (matchedIds.length > 0) {
        query.assignee = { $in: matchedIds };
      }
    }

    const projects = await Project.find({ organizationId: params.organizationId })
      .select('name code status progressPercentage priority')
      .lean();

    if (params.projectQuery && params.projectQuery.trim()) {
      const pq = params.projectQuery.trim().toLowerCase();
      const matchedProjIds = projects
        .filter((p: any) => `${p.name} ${p.code || ''}`.toLowerCase().includes(pq))
        .map((p: any) => p._id);
      if (matchedProjIds.length > 0) {
        query.project = { $in: matchedProjIds };
      }
    }

    const maxLimit = Math.min(25, Math.max(1, Number(params.limit) || 12));
    const [tasks, totalMatching] = await Promise.all([
      Task.find(query)
        .populate('assignee', 'firstName lastName title role')
        .populate('project', 'name code')
        .sort({ updatedAt: -1 })
        .limit(maxLimit)
        .lean(),
      Task.countDocuments(query),
    ]);

    return {
      totalMatching,
      tasks: tasks.map((t: any) => {
        const enriched = enrichTaskWithStages(t);
        return {
          key: t.key,
          title: t.title,
          status: t.status,
          priority: t.priority,
          estimatedHours: t.estimatedHours || 0,
          remainingHours: t.remainingHours ?? t.estimatedHours ?? 0,
          dueDate: t.dueDate,
          assignee: t.assignee ? `${t.assignee.firstName} ${t.assignee.lastName}`.trim() : 'Unassigned',
          project: t.project?.name || 'General',
          stageSummary: enriched.stageSummary,
        };
      }),
      projects: projects.map((p: any) => ({
        name: p.name,
        code: p.code,
        status: p.status,
        progressPercentage: p.progressPercentage || 0,
      })),
    };
  }

  /**
   * Tool 8: Formulate an autonomous workload rebalancing recommendation
   */
  static async proposeWorkloadRebalance(params: {
    organizationId: string;
    employeeId?: string;
    employeeQuery?: string;
    taskId?: string;
    taskKey?: string;
  }) {
    const { organizationId } = params;

    let targetTask: any = null;
    let overloadedUser: any = null;

    if (params.taskKey) {
      targetTask = await Task.findOne({
        key: { $regex: `^${params.taskKey.trim()}$`, $options: 'i' },
      })
        .populate('assignee')
        .lean();
      if (targetTask?.assignee) {
        overloadedUser = targetTask.assignee;
      }
    } else if (params.taskId) {
      targetTask = await Task.findById(params.taskId).populate('assignee').lean();
      if (targetTask?.assignee) {
        overloadedUser = targetTask.assignee;
      }
    } else if (params.employeeId || params.employeeQuery) {
      if (params.employeeId) {
        overloadedUser = await User.findById(params.employeeId).lean();
      } else if (params.employeeQuery) {
        const needle = params.employeeQuery.trim().toLowerCase();
        const users = await User.find({ organizationId, isActive: true }).lean();
        overloadedUser = users.find((u) =>
          `${u.firstName} ${u.lastName}`.toLowerCase().includes(needle)
        );
      }

      if (overloadedUser) {
        targetTask = await Task.findOne({
          assignee: overloadedUser._id,
          status: { $in: ['todo', 'in_progress'] },
        })
          .sort({ estimatedHours: -1 })
          .lean();
      }
    } else {
      const alertData = await this.getCachedAtRiskSummary(organizationId);
      if (alertData.overloadedEmployees.length > 0) {
        const firstOverloaded = alertData.overloadedEmployees[0];
        overloadedUser = await User.findById(firstOverloaded.employeeId).lean();
        targetTask = await Task.findOne({
          assignee: firstOverloaded.employeeId,
          status: { $in: ['todo', 'in_progress'] },
        })
          .sort({ estimatedHours: -1 })
          .lean();
      }
    }

    if (!targetTask || !overloadedUser) {
      return {
        success: false,
        message: 'No overloaded employee or eligible task found for rebalancing.',
      };
    }

    const candidates = await SmartAssignService.getRecommendations({
      taskId: targetTask._id.toString(),
      taskTitle: targetTask.title,
      departmentId: targetTask.department?.toString(),
      organizationId,
      requiredSkills: targetTask.requiredSkills || [],
      priority: targetTask.priority,
      estimatedHours: targetTask.remainingHours || targetTask.estimatedHours || 8.5,
      startDate: targetTask.startDate || new Date(),
      dueDate: targetTask.dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const peerCandidate = candidates.find((c) => c.employeeId !== overloadedUser._id.toString());

    if (!peerCandidate) {
      return {
        success: false,
        message: 'Could not find an alternate eligible team member with sufficient capacity.',
      };
    }

    return {
      success: true,
      taskId: targetTask._id.toString(),
      taskKey: targetTask.key,
      taskTitle: targetTask.title,
      estimatedHours: targetTask.remainingHours || targetTask.estimatedHours,
      priority: targetTask.priority,
      currentAssignee: {
        _id: overloadedUser._id.toString(),
        fullName: `${overloadedUser.firstName} ${overloadedUser.lastName}`.trim(),
        email: overloadedUser.email,
        title: overloadedUser.title,
      },
      recommendedAssignee: {
        _id: peerCandidate.employeeId,
        fullName: peerCandidate.employeeName,
        email: peerCandidate.email,
        title: peerCandidate.title,
        matchScore: peerCandidate.scores.compositeScore,
        skillMatchPercentage: peerCandidate.skillMatchPercentage,
        currentUtilization: peerCandidate.currentUtilization,
        postAssignmentUtilization: peerCandidate.postAssignmentUtilization,
        availableHours: peerCandidate.availableHours,
        explanation: peerCandidate.explanation,
      },
      rebalanceReason: `Shift ${targetTask.remainingHours || targetTask.estimatedHours}h from overloaded ${overloadedUser.firstName} to ${peerCandidate.employeeName} (Utilization moves from ${peerCandidate.currentUtilization}% to ${peerCandidate.postAssignmentUtilization}%).`,
    };
  }

  /**
   * Tool 9: 4-Factor Smart Assign Recommendations for Any Task
   */
  static async recommendAssigneeForTask(params: {
    organizationId: string;
    taskKey?: string;
    title?: string;
    estimatedHours?: number;
    priority?: 'low' | 'medium' | 'high' | 'critical';
    requiredSkills?: string[];
  }) {
    let taskDoc: any = null;
    if (params.taskKey) {
      taskDoc = await Task.findOne({
        key: { $regex: `^${params.taskKey.trim()}$`, $options: 'i' },
      })
        .populate('assignee', 'firstName lastName')
        .lean();
    }

    let skillReqs: { skillId: string; minProficiency: number }[] = taskDoc?.requiredSkills || [];
    if (skillReqs.length === 0 && params.requiredSkills && params.requiredSkills.length > 0) {
      const dbSkills = await Skill.find().lean();
      for (const name of params.requiredSkills) {
        const match = dbSkills.find((s) => s.name.toLowerCase().includes(name.toLowerCase()));
        if (match) skillReqs.push({ skillId: match._id.toString(), minProficiency: 3 });
      }
    }

    const candidates = await SmartAssignService.getRecommendations({
      taskId: taskDoc?._id?.toString(),
      taskTitle: taskDoc?.title || params.title || 'New Task',
      departmentId: taskDoc?.department?.toString(),
      organizationId: params.organizationId,
      requiredSkills: skillReqs,
      priority: taskDoc?.priority || params.priority || 'medium',
      estimatedHours: taskDoc?.remainingHours || taskDoc?.estimatedHours || params.estimatedHours || 8.5,
      startDate: taskDoc?.startDate || new Date(),
      dueDate: taskDoc?.dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const top3 = candidates.slice(0, 3);
    return {
      taskId: taskDoc?._id?.toString() || null,
      taskKey: taskDoc?.key || null,
      taskTitle: taskDoc?.title || params.title || 'Proposed Task',
      currentAssignee: taskDoc?.assignee
        ? `${taskDoc.assignee.firstName} ${taskDoc.assignee.lastName}`.trim()
        : null,
      topCandidates: top3.map((c) => ({
        employeeId: c.employeeId,
        employeeName: c.employeeName,
        title: c.title,
        compositeScore: c.scores.compositeScore,
        skillMatchPercentage: c.skillMatchPercentage,
        currentUtilization: c.currentUtilization,
        postAssignmentUtilization: c.postAssignmentUtilization,
        availableHours: c.availableHours,
        explanation: c.explanation,
      })),
    };
  }

  /**
   * Tool 10: Historical-Calibrated Task Breakdown, Stages & Effort Estimation
   */
  static async estimateTaskEffortAndSkills(params: {
    title: string;
    description: string;
    organizationId?: string;
  }) {
    const { title, description } = params;
    const combined = `${title} ${description}`.toLowerCase();

    const [allSkills, similarTasks] = await Promise.all([
      Skill.find().lean(),
      Task.find({ status: 'completed', actualHours: { $gt: 0 } })
        .select('title estimatedHours actualHours priority')
        .sort({ updatedAt: -1 })
        .limit(20)
        .lean(),
    ]);

    const matchedSkills: Array<{ skillId: string; name: string; minProficiency: number }> = [];
    for (const s of allSkills) {
      if (combined.includes(s.name.toLowerCase())) {
        matchedSkills.push({
          skillId: s._id.toString(),
          name: s.name,
          minProficiency: 3,
        });
      }
    }

    if (matchedSkills.length === 0 && allSkills.length > 0) {
      matchedSkills.push({ skillId: allSkills[0]._id.toString(), name: allSkills[0].name, minProficiency: 3 });
      if (allSkills.length > 1) {
        matchedSkills.push({ skillId: allSkills[1]._id.toString(), name: allSkills[1].name, minProficiency: 2 });
      }
    }

    // Calibrate hours from scope keywords + historical completed tasks
    let estimatedHours = 8.5; // Standard 1 working day (8h 30m)
    let priority: 'low' | 'medium' | 'high' | 'critical' = 'medium';

    const wordCount = description.split(/\s+/).filter(Boolean).length;
    if (combined.includes('urgent') || combined.includes('critical') || combined.includes('production') || combined.includes('outage')) {
      priority = 'critical';
      estimatedHours = 17; // 2 working days
    } else if (
      combined.includes('sso') ||
      combined.includes('refactor') ||
      combined.includes('architecture') ||
      combined.includes('integration') ||
      combined.includes('multi-tenant') ||
      wordCount > 25
    ) {
      priority = 'high';
      estimatedHours = 25.5; // 3 working days
    } else if (combined.includes('bug') || combined.includes('fix') || combined.includes('minor') || combined.includes('copy')) {
      priority = 'low';
      estimatedHours = 4;
    }

    const titleTokens = title
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length > 3);
    const matchingHistorical = similarTasks.filter((t) =>
      titleTokens.some((tok) => t.title.toLowerCase().includes(tok))
    );

    if (matchingHistorical.length > 0) {
      const avgHistorical =
        matchingHistorical.reduce((sum, t) => sum + (t.actualHours || t.estimatedHours || 8.5), 0) /
        matchingHistorical.length;
      estimatedHours = Math.round(((estimatedHours + avgHistorical) / 2) * 2) / 2;
    }

    const stages = [
      {
        title: 'Requirements & Scope',
        stakeholderRole: 'Product / Lead',
        hours: Math.round(estimatedHours * 0.15 * 10) / 10,
      },
      {
        title: 'Core Implementation',
        stakeholderRole: 'Developer',
        hours: Math.round(estimatedHours * 0.5 * 10) / 10,
      },
      {
        title: 'Testing & QA Verification',
        stakeholderRole: 'QA Engineer',
        hours: Math.round(estimatedHours * 0.2 * 10) / 10,
      },
      {
        title: 'Final Review & Sign-off',
        stakeholderRole: 'Stakeholder',
        hours: Math.round(estimatedHours * 0.15 * 10) / 10,
      },
    ];

    const workingDaysApprox = Math.max(0.5, Math.round((estimatedHours / ENV.STANDARD_DAILY_HOURS) * 10) / 10);

    return {
      title,
      description,
      estimatedHours,
      workingDaysApprox,
      priority,
      matchedSkills,
      stages,
      subtasks: stages.map((st) => ({ title: `${st.title} (${st.stakeholderRole})`, hours: st.hours })),
      historicalSampleCount: matchingHistorical.length,
      reasoning: `Estimated ${estimatedHours}h (~${workingDaysApprox} days at ${ENV.STANDARD_DAILY_HOURS}h/day) at ${priority.toUpperCase()} priority based on scope complexity, skills (${matchedSkills.map((m) => m.name).join(', ')})${matchingHistorical.length > 0 ? `, and ${matchingHistorical.length} similar completed task(s)` : ''}.`,
    };
  }

  /**
   * Execute Reassignment with Manager Approval & Audit Trail
   */
  static async executeRebalance(params: {
    taskId: string;
    newAssigneeId: string;
    executedById: string;
    reason?: string;
  }) {
    const task = await Task.findById(params.taskId);
    if (!task) throw new Error('Task not found');

    const previousAssigneeId = task.assignee;
    task.assignee = new mongoose.Types.ObjectId(params.newAssigneeId);

    task.activityHistory.push({
      action: 'ai_rebalance_reassigned',
      performedBy: new mongoose.Types.ObjectId(params.executedById),
      timestamp: new Date(),
      details: params.reason || 'Workload rebalanced by AI Agent recommendation with Manager acceptance.',
    });

    await task.save();

    await TaskAssignmentHistory.create({
      taskId: task._id,
      previousAssigneeId,
      newAssigneeId: task.assignee,
      assignedById: new mongoose.Types.ObjectId(params.executedById),
      reason: params.reason || 'AI Rebalance Execution',
      wasSmartRecommended: true,
      recommendationScore: 95,
      recommendationExplanation: 'Autonomous workload rebalance execution approved by manager.',
    });

    await NotificationService.createNotification({
      recipientId: params.newAssigneeId,
      type: 'task_assigned',
      title: 'Workload Rebalance: New Task Assigned',
      message: `You were assigned task "${task.title}" (${task.key}) as part of an autonomous workload rebalance.`,
      entityId: task._id.toString(),
      entityType: 'task',
    });

    this.invalidateOperationalCaches();
    return task;
  }

  /**
   * Execute 1-click Task Creation directly from an AI Estimation Card
   */
  static async createTaskFromEstimate(params: {
    organizationId: string;
    creatorId: string;
    title: string;
    description?: string;
    estimatedHours?: number;
    priority?: 'low' | 'medium' | 'high' | 'critical';
    requiredSkills?: Array<{ skillId: string; minProficiency?: number }>;
    stages?: Array<{ title: string; stakeholderRole?: string }>;
    assigneeId?: string;
  }) {
    const defaultProject =
      (await Project.findOne({ organizationId: params.organizationId, status: 'active' }).lean()) ||
      (await Project.findOne({ organizationId: params.organizationId }).lean());

    if (!defaultProject) {
      throw new Error('No active project found in organization to attach this task.');
    }

    const totalCount = await Task.countDocuments();
    let seq = 100 + totalCount + 1;
    let key = `WS-${seq}`;
    while (await Task.exists({ key })) {
      seq += 1;
      key = `WS-${seq}`;
    }

    const stagesInput =
      params.stages && params.stages.length > 0
        ? params.stages.map((s, idx) => ({
            title: s.title.trim(),
            order: idx + 1,
            status: 'pending' as const,
            stakeholderRole: s.stakeholderRole || 'Contributor',
          }))
        : buildDefaultStagesForStatus('todo');

    const estHours = Math.max(1, Number(params.estimatedHours || ENV.STANDARD_DAILY_HOURS));
    const startDate = new Date();
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + Math.max(2, Math.ceil(estHours / ENV.STANDARD_DAILY_HOURS) + 1));

    const task = await Task.create({
      title: params.title.trim(),
      key,
      description: params.description?.trim() || 'Created from WorkSphere AI Assistant task estimation.',
      project: defaultProject._id,
      department: defaultProject.departmentId,
      team: defaultProject.teamId,
      assignee: params.assigneeId ? new mongoose.Types.ObjectId(params.assigneeId) : undefined,
      creator: new mongoose.Types.ObjectId(params.creatorId),
      requiredSkills: (params.requiredSkills || [])
        .filter((s) => s.skillId)
        .map((s) => ({
          skillId: new mongoose.Types.ObjectId(s.skillId),
          minProficiency: s.minProficiency || 3,
        })),
      priority: params.priority || 'medium',
      status: 'todo',
      estimatedHours: estHours,
      remainingHours: estHours,
      actualHours: 0,
      stages: stagesInput,
      startDate,
      dueDate,
      activityHistory: [
        {
          action: 'ai_task_created',
          performedBy: new mongoose.Types.ObjectId(params.creatorId),
          timestamp: new Date(),
          details: `Created via AI Copilot estimate (${estHours}h, ${stagesInput.length} stages)`,
        },
      ],
    });

    if (params.assigneeId) {
      await NotificationService.createNotification({
        recipientId: params.assigneeId,
        type: 'task_assigned',
        title: 'New AI-Planned Task Assigned',
        message: `You were assigned "${task.title}" (${task.key}).`,
        entityId: task._id.toString(),
        entityType: 'task',
      });
    }

    this.invalidateOperationalCaches();
    return task;
  }

  /**
   * Build WorkSphere domain-trained system instruction tailored to current user & role.
   */
  private static buildSystemInstruction(params: {
    userName: string;
    userRole: string;
  }): string {
    const canReassign = CAN_REASSIGN_ROLES.has(params.userRole);
    const todayStr = new Date().toISOString().split('T')[0];

    return `You are the **WorkSphere Enterprise Operations Copilot** — an expert workforce capacity analyst, resource planner, and execution assistant.

## Current Session Context
- **Authenticated User**: ${params.userName}
- **Role**: ${params.userRole.toUpperCase()} (${canReassign ? 'Has permission to reassign tasks, rebalance workloads, and create tasks' : 'Employee view — focus on personal tasks, stages, leaves, and capacity; cannot execute org-wide reassignments'})
- **Today's Date**: ${todayStr}

## Trained WorkSphere Platform Rules (Follow Strictly)
1. **Standard Workweek Policy**: 6 working days per week (**Monday–Saturday**), **${ENV.STANDARD_DAILY_HOURS} hours/day** (**51 hours/week**), unless a custom \`WorkingSchedule\` overrides an employee.
2. **Net Available Capacity & WFH Policy**: \`Scheduled Shift Hours - Public Holidays - Non-Overlapping Approved Leaves\`. Leaves falling on a public holiday are NEVER subtracted twice. **Work From Home (\`wfh\`)** keeps full \`${ENV.STANDARD_DAILY_HOURS}h/day\` working capacity (WFH employees remain available for task execution).
3. **Utilization Bands**:
   - \`0–69%\`: Underutilized
   - \`70–89%\`: Balanced (Target Healthy Zone)
   - \`90–100%\`: Near Capacity
   - \`>100%\`: Overloaded (requires rebalancing)
4. **4-Factor Smart Assignment Algorithm**:
   - Skill Match (**40%**) + Capacity Headroom (**35%**) + Free Schedule Days (**15%**) + Priority Suitability (**10%**).
5. **Corporate Role Hierarchy & Task Stages**:
   - **Team Leads** oversee day-to-day technical execution, **Stage 1 (Requirements & Scope)** review, team-level task creation, and **Team Chat** (\`/dashboard/chat\`) collaboration.
   - **Managers** oversee cross-team planning, leave/WFH approvals, and **Stage 4 (Final Review & Sign-Off)** lock before task completion.
   - Every task tracks ordered stages showing exact \`Completed up to\` stage vs \`Still Pending\` stages and distinct stakeholder owners per stage.

## Operating Guidelines
- **Always call live tools first** before quoting ANY number, manager/lead name, utilization %, task key, stage status, leave/WFH, or employee name. Never fabricate metrics.
- For ANY question about **who manages a team/department, who is a Team Lead, reporting hierarchy, or team members**, call \`getOrganizationStructureAndManagers\`.
- For ANY question listing or filtering **tasks, projects, under_review items, blocked items, or pending work**, call \`queryTasksAndProjects\`.
- You may call multiple tools in one turn if needed.
- For casual greetings ("hi", "hello", "what can you do?"), answer concisely in a friendly way without dumping massive tables unless asked, and suggest 3 tailored actions relevant to a \`${params.userRole}\`.
- **NEVER mention internal tool or function names** (such as \`recommendAssigneeForTask\`, \`proposeWorkloadRebalance\`, \`findAvailableEmployees\`, \`getDeadlineRisks\`, etc.) in your final reply text—write natural instructions for the user (e.g. "open **Task Assignment**" or "ask me to rebalance workload").
- Format answers clearly in crisp Markdown using short headings (\`###\`), bold key numbers/names, bullet points, and concise actionable recommendations.`;
  }

  /**
   * Execute a declared WorkSphere tool safely from either Gemini Function Calling or fallback router.
   */
  private static async executeNamedTool(
    toolName: string,
    args: Record<string, any>,
    ctx: { organizationId: string; userId: string; canReassign: boolean }
  ): Promise<{ result: any; cards: AiActionCard[] }> {
    const cards: AiActionCard[] = [];

    switch (toolName) {
      case 'getWorkforceOverview': {
        const result = await this.getWorkforceOverview(ctx.organizationId);
        if (result.overloadedEmployeesCount > 0 || result.overdueTasksCount > 0) {
          cards.push({
            type: 'deadline_risk',
            title: 'Open Workload & Risk Center',
            description: `${result.overloadedEmployeesCount} overloaded staff, ${result.overdueTasksCount} overdue & ${result.blockedTasksCount} blocked tasks.`,
            data: { link: '/dashboard/workload' },
          });
        }
        return { result, cards };
      }

      case 'getOverloadedStaff': {
        const result = await this.getOverloadedStaff(ctx.organizationId);
        return { result, cards };
      }

      case 'getDeadlineRisks': {
        const result = await this.getDeadlineRisks(ctx.organizationId);
        const overdueCount = result.summary?.overdueCount ?? result.overdueTasks.length;
        const approachingCount = result.summary?.approaching48hCount ?? result.approachingDeadlineTasks.length;
        const blockedCount = result.summary?.blockedCount ?? result.blockedTasks.length;
        cards.push({
          type: 'deadline_risk',
          title: 'View At-Risk Tasks in Workload Center',
          description: `${overdueCount} overdue, ${approachingCount} due <48h, ${blockedCount} blocked.`,
          data: { link: '/dashboard/workload' },
        });
        return { result, cards };
      }

      case 'inspectTaskStagesAndStakeholders': {
        const result = await this.inspectTaskStagesAndStakeholders({
          organizationId: ctx.organizationId,
          taskKey: args.taskKey,
          query: args.query,
          stageStatus: args.stageStatus,
        });
        if (result.tasks.length > 0) {
          const top = result.tasks[0];
          cards.push({
            type: 'task_detail',
            title: `Open ${top.key}: ${top.title}`,
            description: `${top.stageSummary.completedStages}/${top.stageSummary.totalStages} stages done${top.stageSummary.nextPendingStage ? ` • Next: ${top.stageSummary.nextPendingStage}` : ''}`,
            data: { taskId: top.taskId, link: top.taskUrl },
          });
        }
        return { result, cards };
      }

      case 'getEmployeeWorkloadAndSchedule': {
        const result = await this.getEmployeeWorkloadAndSchedule({
          organizationId: ctx.organizationId,
          requesterId: ctx.userId,
          employeeQuery: args.employeeQuery,
          daysAhead: args.daysAhead,
        });
        return { result, cards };
      }

      case 'findAvailableEmployees': {
        const result = await this.findAvailableEmployees({
          organizationId: ctx.organizationId,
          skillName: args.skillName,
          departmentName: args.departmentName,
          minHoursNeeded: args.minHoursNeeded,
          daysAhead: args.daysAhead,
        });
        return { result, cards };
      }

      case 'getLeavesAndHolidaysSummary': {
        const result = await this.getLeavesAndHolidaysSummary({
          organizationId: ctx.organizationId,
          daysAhead: args.daysAhead,
        });
        return { result, cards };
      }

      case 'proposeWorkloadRebalance': {
        const result = await this.proposeWorkloadRebalance({
          organizationId: ctx.organizationId,
          taskKey: args.taskKey,
          employeeQuery: args.employeeQuery,
        });
        if (result.success && ctx.canReassign) {
          cards.push({
            type: 'rebalance',
            title: `Rebalance ${result.taskKey} → ${result.recommendedAssignee?.fullName}`,
            description: result.rebalanceReason || 'Shift workload to balanced peer.',
            data: {
              taskId: result.taskId,
              taskKey: result.taskKey,
              newAssigneeId: result.recommendedAssignee?._id,
              newAssigneeName: result.recommendedAssignee?.fullName,
              reason: result.rebalanceReason,
            },
          });
        }
        return { result, cards };
      }

      case 'recommendAssigneeForTask': {
        const result = await this.recommendAssigneeForTask({
          organizationId: ctx.organizationId,
          taskKey: args.taskKey,
          title: args.title,
          estimatedHours: args.estimatedHours,
          priority: args.priority,
          requiredSkills: args.requiredSkills,
        });
        if (result.taskId && result.topCandidates.length > 0 && ctx.canReassign) {
          const best = result.topCandidates[0];
          cards.push({
            type: 'smart_assign',
            title: `Assign ${result.taskKey} → ${best.employeeName}`,
            description: `Score ${best.compositeScore}/100 • Post-assign util ${best.postAssignmentUtilization}% (${best.explanation})`,
            data: {
              taskId: result.taskId,
              taskKey: result.taskKey,
              newAssigneeId: best.employeeId,
              newAssigneeName: best.employeeName,
              reason: `AI 4-Factor Smart Assignment (score ${best.compositeScore}/100)`,
            },
          });
        }
        return { result, cards };
      }

      case 'estimateTaskEffortAndSkills': {
        const result = await this.estimateTaskEffortAndSkills({
          title: args.title || 'New Enterprise Task',
          description: args.description || args.title || '',
          organizationId: ctx.organizationId,
        });
        if (ctx.canReassign) {
          cards.push({
            type: 'task_estimation',
            title: `Create Task (${result.estimatedHours}h • ${result.priority.toUpperCase()})`,
            description: `${result.stages.length} ordered stages • Skills: ${result.matchedSkills.map((s) => s.name).join(', ')}`,
            data: result,
          });
        }
        return { result, cards };
      }

      case 'getOrganizationStructureAndManagers': {
        const result = await this.getOrganizationStructureAndManagers({
          organizationId: ctx.organizationId,
          departmentOrTeamQuery: args.departmentOrTeamQuery,
        });
        return { result, cards };
      }

      case 'queryTasksAndProjects': {
        const result = await this.queryTasksAndProjects({
          organizationId: ctx.organizationId,
          status: args.status,
          priority: args.priority,
          search: args.search,
          assigneeQuery: args.assigneeQuery,
          projectQuery: args.projectQuery,
          limit: args.limit,
        });
        return { result, cards };
      }

      default:
        return { result: { error: `Unknown tool ${toolName}` }, cards };
    }
  }

  /**
   * Native Gemini Multi-Turn Tool-Calling Engine (primary + automatic secondary model fallback)
   */
  private static async runGeminiAgentLoop(params: {
    systemInstruction: string;
    pastMessages: Array<{ role: string; content: string }>;
    currentMessage: string;
    ctx: { organizationId: string; userId: string; canReassign: boolean };
  }): Promise<{
    reply: string;
    toolCalls: Array<{ name: string; args?: Record<string, any>; result?: Record<string, any> }>;
    actionCards: AiActionCard[];
  } | null> {
    const apiKey = ENV.GEMINI_API_KEY;
    if (!apiKey) return null;

    const invokeModel = async (model: string, contents: any[], allowTools: boolean) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const payload: any = {
        system_instruction: { parts: [{ text: params.systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.25,
          maxOutputTokens: 1200,
        },
      };
      if (allowTools) {
        payload.tools = [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }];
        payload.toolConfig = { functionCallingConfig: { mode: 'AUTO' } };
      } else {
        payload.tools = [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }];
        payload.toolConfig = { functionCallingConfig: { mode: 'NONE' } };
      }
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 11000);
      let res: Response;
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timeoutId);
      }
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw new Error(`Gemini ${model} (${res.status}): ${errBody.slice(0, 180)}`);
      }
      return (await res.json()) as any;
    };

    const contents: any[] = [];
    for (const m of params.pastMessages) {
      contents.push({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: m.content }],
      });
    }
    contents.push({
      role: 'user',
      parts: [{ text: params.currentMessage }],
    });

    const executedToolCalls: Array<{ name: string; args?: Record<string, any>; result?: Record<string, any> }> = [];
    const collectedCards: AiActionCard[] = [];
    let activeModel = GEMINI_PRIMARY_MODEL;
    const MAX_ROUNDS = 3;
    const TOTAL_GEMINI_BUDGET_MS = 20000;
    const loopStartedAt = Date.now();

    for (let round = 0; round < MAX_ROUNDS; round++) {
      if (Date.now() - loopStartedAt > TOTAL_GEMINI_BUDGET_MS) {
        console.warn('[Gemini] Total time budget exceeded; triggering deterministic fallback.');
        break;
      }
      const allowTools = round < MAX_ROUNDS - 1;
      let responseJson: any;
      try {
        responseJson = await invokeModel(activeModel, contents, allowTools);
      } catch (err: any) {
        if (activeModel === GEMINI_PRIMARY_MODEL && Date.now() - loopStartedAt < 12000) {
          console.warn(`[Gemini] Switching to ${GEMINI_SECONDARY_MODEL}:`, err.message);
          activeModel = GEMINI_SECONDARY_MODEL;
          responseJson = await invokeModel(activeModel, contents, allowTools);
        } else {
          throw err;
        }
      }

      const candidateContent = responseJson?.candidates?.[0]?.content;
      const parts: any[] = candidateContent?.parts || [];
      const fnCallParts = parts.filter((p) => p.functionCall);

      if (fnCallParts.length === 0) {
        const text = parts
          .map((p) => p.text || '')
          .join('\n')
          .trim();
        if (!text) return null;
        return {
          reply: text,
          toolCalls: executedToolCalls,
          actionCards: collectedCards,
        };
      }

      // Preserve exact model parts (including Gemini 3/3.5 thoughtSignature)
      contents.push({ role: 'model', parts });

      // Execute all requested tool calls concurrently
      const toolResults = await Promise.all(
        fnCallParts.map(async (part) => {
          const fnName = part.functionCall.name;
          const fnArgs = part.functionCall.args || {};
          const { result, cards } = await this.executeNamedTool(fnName, fnArgs, params.ctx);
          return { fnName, fnArgs, result, cards };
        })
      );

      const responseParts = toolResults.map((tr) => {
        executedToolCalls.push({ name: tr.fnName, args: tr.fnArgs, result: tr.result });
        collectedCards.push(...tr.cards);
        return {
          functionResponse: {
            name: tr.fnName,
            response: { output: tr.result },
          },
        };
      });

      contents.push({ role: 'user', parts: responseParts });
    }

    return null;
  }

  /**
   * Upgraded Deterministic NLU Fallback Router (used only when Gemini API key is missing/unreachable)
   */
  private static async runFallbackRouter(params: {
    message: string;
    userName: string;
    userRole: string;
    ctx: { organizationId: string; userId: string; canReassign: boolean };
  }): Promise<{
    reply: string;
    toolCalls: any[];
    actionCards: AiActionCard[];
  }> {
    const msg = params.message.trim();
    const lower = msg.toLowerCase();
    const toolCalls: any[] = [];
    const actionCards: AiActionCard[] = [];

    const taskKeyMatch = msg.match(/\bWS-\d+\b/i);
    const taskKey = taskKeyMatch ? taskKeyMatch[0].toUpperCase() : undefined;

    // 1. Casual greetings
    if (/^(hi|hello|hey|good morning|good afternoon|good evening|help|what can you do)\b/i.test(lower) && msg.length < 40) {
      return {
        reply: `### 👋 Hello ${params.userName}\n\nI am your **WorkSphere Operations Copilot**, trained on your 6-day / ${ENV.STANDARD_DAILY_HOURS}h capacity ledger, step-level Task Stages, and 4-Factor Smart Assignment rules.\n\nTry asking:\n* **"Who is available right now for a React or QA task?"**\n* **"Check my tasks, stages, and capacity this week"**\n* **"Suggest a workload rebalance for overloaded staff"**\n* **"Show deadline risks, overdue, and blocked tasks"**`,
        toolCalls,
        actionCards,
      };
    }

    // 1b. Deadline Risks + Stage Bottlenecks combined or deadline risk priority
    if (/\b(overdue|48h|approaching|deadline risk|bottleneck|blocked)\b/i.test(lower) && !taskKey) {
      const [{ result: riskRes, cards: riskCards }, { result: stageRes, cards: stageCards }] = await Promise.all([
        this.executeNamedTool('getDeadlineRisks', {}, params.ctx),
        this.executeNamedTool('inspectTaskStagesAndStakeholders', { stageStatus: 'pending' }, params.ctx),
      ]);
      toolCalls.push(
        { name: 'getDeadlineRisks', args: {}, result: riskRes },
        { name: 'inspectTaskStagesAndStakeholders', args: { stageStatus: 'pending' }, result: stageRes }
      );
      actionCards.push(...riskCards, ...stageCards.slice(0, 1));

      const overdueCount = riskRes.summary?.overdueCount ?? riskRes.overdueTasks.length;
      const approachingCount = riskRes.summary?.approaching48hCount ?? riskRes.approachingDeadlineTasks.length;
      const blockedCount = riskRes.summary?.blockedCount ?? riskRes.blockedTasks.length;
      const atRiskProjCount = riskRes.summary?.atRiskProjectsCount ?? riskRes.atRiskProjects.length;

      let reply = `### 🚨 Deadlines, Overdue & Stage Bottlenecks\n\n`;
      reply += `* **Overdue Tasks**: **${overdueCount}**\n`;
      reply += `* **Approaching Deadlines (<48h)**: **${approachingCount}**\n`;
      reply += `* **Blocked Tasks**: **${blockedCount}**\n`;
      reply += `* **At-Risk Projects**: **${atRiskProjCount}**\n\n`;

      if (riskRes.overdueTasks.length > 0) {
        reply += `#### Top Overdue Deliverables:\n`;
        riskRes.overdueTasks.slice(0, 5).forEach((t: any) => {
          reply += `* **${t.key}**: *${t.title}* — **${t.assignee}** (${t.priority?.toUpperCase?.() || 'MEDIUM'})\n`;
        });
        reply += '\n';
      }
      if (riskRes.blockedTasks.length > 0) {
        reply += `#### Blocked Tasks:\n`;
        riskRes.blockedTasks.slice(0, 4).forEach((t: any) => {
          reply += `* **${t.key}**: *${t.title}* — **${t.assignee}**\n`;
        });
        reply += '\n';
      }
      if (stageRes.tasks?.length > 0) {
        reply += `#### Pending Stage Bottlenecks:\n`;
        stageRes.tasks.slice(0, 4).forEach((t: any) => {
          reply += `* **${t.key}**: Next stage **${t.stageSummary?.nextPendingStage || 'Pending'}** (${t.stageSummary?.completedStages}/${t.stageSummary?.totalStages} Done)\n`;
        });
      }
      return { reply, toolCalls, actionCards };
    }

    // 2. Task Stage / Specific Task Key Inspection
    if (taskKey || /\b(stage|stages|stakeholder|qa|testing|sign-off|milestone|waiting on)\b/i.test(lower)) {
      const args = { taskKey, query: taskKey ? undefined : lower.includes('qa') ? 'qa' : undefined };
      const { result, cards } = await this.executeNamedTool('inspectTaskStagesAndStakeholders', args, params.ctx);
      toolCalls.push({ name: 'inspectTaskStagesAndStakeholders', args, result });
      actionCards.push(...cards);

      if (result.matchedCount === 0) {
        return {
          reply: `### 🔍 Task Stage Lookup\n\nNo matching active tasks were found${taskKey ? ` for **${taskKey}**` : ''}.`,
          toolCalls,
          actionCards,
        };
      }

      let reply = `### 🧩 Task Stages & Stakeholder Progress (${result.matchedCount} found)\n\n`;
      for (const t of result.tasks.slice(0, 4)) {
        reply += `**${t.key}: ${t.title}** — *${t.stageSummary.completedStages}/${t.stageSummary.totalStages} Done* (Primary: ${t.primaryAssignee})\n`;
        t.stages.forEach((s: any) => {
          reply += `* ${s.status === 'completed' ? '✅' : '⏳'} Stage ${s.order}: **${s.title}** — *${s.stakeholderRole}* (${s.stakeholderName})\n`;
        });
        reply += '\n';
      }
      return { reply, toolCalls, actionCards };
    }

    // 3. Rebalance / Overload
    if (/\b(rebalance|overload|burnout|shift task|offload)\b/i.test(lower)) {
      const { result, cards } = await this.executeNamedTool('proposeWorkloadRebalance', { taskKey }, params.ctx);
      toolCalls.push({ name: 'proposeWorkloadRebalance', args: { taskKey }, result });
      actionCards.push(...cards);

      const reply = result.success
        ? `### ⚖️ Workload Rebalance Proposal\n\nTask **${result.taskKey}** (*${result.taskTitle}*, ${result.estimatedHours}h) should move from overloaded **${result.currentAssignee?.fullName}** to **${result.recommendedAssignee?.fullName}**.\n\n* **4-Factor Match Score**: **${result.recommendedAssignee?.matchScore}/100**\n* **Capacity Impact**: **${result.recommendedAssignee?.currentUtilization}% → ${result.recommendedAssignee?.postAssignmentUtilization}%**\n* **Reasoning**: ${result.recommendedAssignee?.explanation}`
        : `### 🟢 Healthy Capacity Balance\n\n${result.message}`;
      return { reply, toolCalls, actionCards };
    }

    // 4. Smart Assign / Recommend Assignee
    if (/\b(recommend|who should|assign|best person|smart assign)\b/i.test(lower)) {
      const args = { taskKey, title: msg };
      const { result, cards } = await this.executeNamedTool('recommendAssigneeForTask', args, params.ctx);
      toolCalls.push({ name: 'recommendAssigneeForTask', args, result });
      actionCards.push(...cards);

      let reply = `### 🎯 4-Factor Smart Assignment Recommendations\n\n`;
      if (result.topCandidates.length === 0) {
        reply += 'No eligible candidates with sufficient capacity were found in this window.';
      } else {
        result.topCandidates.forEach((c: any, i: number) => {
          reply += `${i + 1}. **${c.employeeName}** (${c.title}) — Score: **${c.compositeScore}/100**, Util: ${c.currentUtilization}% → **${c.postAssignmentUtilization}%**, Free: ${c.availableHours}h\n`;
        });
      }
      return { reply, toolCalls, actionCards };
    }

    // 5. Available Staff / Who is Free
    if (/\b(available|free|headroom|capacity left|who can take|bench)\b/i.test(lower)) {
      const skillMatch = lower.match(/\b(react|node\.?js|typescript|python|mongodb|qa|testing|devops|docker|aws|ui\/ux|figma)\b/i);
      const args = { skillName: skillMatch?.[1] };
      const { result, cards } = await this.executeNamedTool('findAvailableEmployees', args, params.ctx);
      toolCalls.push({ name: 'findAvailableEmployees', args, result });
      actionCards.push(...cards);

      let reply = `### 🟢 Available Staff Ranking${args.skillName ? ` (Skill: ${args.skillName})` : ''}\n\n`;
      result.candidates.slice(0, 5).forEach((c: any, idx: number) => {
        reply += `${idx + 1}. **${c.fullName}** (*${c.department}*) — **${c.headroomHours}h free** (${c.utilizationPercentage}% used)\n`;
      });
      if (result.candidates.length === 0) reply += 'No employees with free headroom matched your criteria.';
      return { reply, toolCalls, actionCards };
    }

    // 6. Leaves, WFH & Holidays
    if (/\b(leave|leaves|wfh|work from home|remote|holiday|holidays|absent|pto|time off|vacation)\b/i.test(lower)) {
      const { result, cards } = await this.executeNamedTool('getLeavesAndHolidaysSummary', { daysAhead: 14 }, params.ctx);
      toolCalls.push({ name: 'getLeavesAndHolidaysSummary', args: { daysAhead: 14 }, result });
      actionCards.push(...cards);

      let reply = `### 📅 Leaves, WFH & Holidays (Next 14 Days)\n\n`;
      reply += `* **Approved Leaves / WFH**: **${result.approvedLeaves.length}**\n`;
      result.approvedLeaves.slice(0, 6).forEach((l: any) => {
        reply += `  * **${l.employeeName}** — ${l.leaveType === 'wfh' ? 'Work From Home (Full Capacity Retained)' : l.leaveType} (${l.totalDays}d)\n`;
      });
      reply += `* **Pending Requests**: **${result.pendingLeaves.length}**\n`;
      reply += `* **Upcoming Holidays**: **${result.upcomingHolidays.length}**\n`;
      result.upcomingHolidays.forEach((h: any) => {
        reply += `  * **${h.name}** (${new Date(h.date).toLocaleDateString()})\n`;
      });
      return { reply, toolCalls, actionCards };
    }

    // 6b. Organization Structure, Managers, Team Leads & Reporting Hierarchy
    if (/\b(manager|managers|team lead|lead of|who manages|hierarchy|reporting|organization|departments|which team|data analytics|qa team|devops|engineering team)\b/i.test(lower)) {
      const deptMatch = lower.match(/\b(data analytics|data analyst|qa|quality assurance|devops|cloud|ai|ml|engineering|product|design|exam)\b/i);
      const { result, cards } = await this.executeNamedTool(
        'getOrganizationStructureAndManagers',
        { departmentOrTeamQuery: deptMatch?.[1] },
        params.ctx
      );
      toolCalls.push({ name: 'getOrganizationStructureAndManagers', args: { departmentOrTeamQuery: deptMatch?.[1] }, result });
      actionCards.push(...cards);

      let reply = `### 🏢 WorkSphere Reporting Structure & Managers\n\n`;
      if (result.overallManager) {
        reply += `* **Overall Team Manager (Admin)**: **${result.overallManager.fullName}** (${result.overallManager.title})\n\n`;
      }
      result.managers.forEach((m: any) => {
        const leadNames = m.teamLeads?.length ? m.teamLeads.map((l: any) => l.fullName).join(', ') : 'Direct Manager Oversight';
        reply += `* **${m.fullName}** — *${m.title}* (${m.department}) • **${m.totalMembers} staff** • Team Lead(s): **${leadNames}**\n`;
      });
      return { reply, toolCalls, actionCards };
    }

    // 6c. Task & Project Listing / Status Filtering
    if (/\b(tasks|under review|in progress|todo|completed tasks|projects|pending approval|sign-off|sign off)\b/i.test(lower)) {
      let status: string | undefined;
      if (/under review|pending approval|sign.?off/i.test(lower)) status = 'under_review';
      else if (/in progress/i.test(lower)) status = 'in_progress';
      else if (/blocked/i.test(lower)) status = 'blocked';
      else if (/completed|done/i.test(lower)) status = 'completed';
      else if (/todo/i.test(lower)) status = 'todo';

      const { result, cards } = await this.executeNamedTool(
        'queryTasksAndProjects',
        { status, limit: 10 },
        params.ctx
      );
      toolCalls.push({ name: 'queryTasksAndProjects', args: { status }, result });
      actionCards.push(...cards);

      let reply = `### 📋 Live Tasks${status ? ` (${status.replace('_', ' ').toUpperCase()})` : ''}\n\n`;
      reply += `* **Matching Tasks**: **${result.totalMatching}**\n\n`;
      result.tasks.slice(0, 8).forEach((t: any) => {
        reply += `* **${t.key}**: *${t.title}* — **${t.assignee}** (${t.priority.toUpperCase()} • ${t.stageSummary?.completedCount || 0}/${t.stageSummary?.totalCount || 0} stages)\n`;
      });
      return { reply, toolCalls, actionCards };
    }

    // 7. Personal Workload / "My Tasks / My Capacity"
    if (/\b(my task|my capacity|my workload|my schedule|my hours)\b/i.test(lower)) {
      const { result, cards } = await this.executeNamedTool(
        'getEmployeeWorkloadAndSchedule',
        { employeeQuery: 'me' },
        params.ctx
      );
      toolCalls.push({ name: 'getEmployeeWorkloadAndSchedule', args: { employeeQuery: 'me' }, result });
      actionCards.push(...cards);

      if (!result.found) return { reply: result.message, toolCalls, actionCards };
      let reply = `### 👤 Personal Capacity & Stages (${result.employee.fullName})\n\n`;
      reply += `* **7-Day Utilization**: **${result.capacity.utilizationPercentage}%** (${result.capacity.workloadLevel})\n`;
      reply += `* **Planned / Available**: **${result.capacity.plannedHours}h / ${result.capacity.availableCapacityHours}h** (${result.capacity.headroomHours}h free)\n`;
      reply += `* **Active Assigned or Stage Tasks**: **${result.activeTasks.length}**\n\n`;
      result.activeTasks.slice(0, 5).forEach((t: any) => {
        reply += `* **${t.key}**: *${t.title}* — ${t.stageProgress}${t.nextPendingStage ? ` (Next: ${t.nextPendingStage})` : ''}\n`;
      });
      return { reply, toolCalls, actionCards };
    }

    // 8. Deadline Risks
    if (/\b(risk|deadline|overdue|blocked|slip)\b/i.test(lower)) {
      const { result, cards } = await this.executeNamedTool('getDeadlineRisks', {}, params.ctx);
      toolCalls.push({ name: 'getDeadlineRisks', args: {}, result });
      actionCards.push(...cards);

      let reply = `### 🚨 Milestone & Deadline Risk Summary\n\n`;
      reply += `* **Overdue Tasks**: **${result.overdueTasks.length}**\n`;
      reply += `* **Due Within 48 Hours**: **${result.approachingDeadlineTasks.length}**\n`;
      reply += `* **Actively Blocked**: **${result.blockedTasks.length}**\n`;
      reply += `* **At-Risk Projects**: **${result.atRiskProjects.length}**\n`;
      return { reply, toolCalls, actionCards };
    }

    // 9. Estimation & Task Creation
    if (/\b(estimate|breakdown|how long|subtask|create task)\b/i.test(lower)) {
      const cleanTitle = msg.replace(/\b(estimate|effort|and|skills|for|breakdown|how long|subtask|create task)\b/gi, '').trim() || 'New Enterprise Feature';
      const { result, cards } = await this.executeNamedTool(
        'estimateTaskEffortAndSkills',
        { title: cleanTitle, description: msg },
        params.ctx
      );
      toolCalls.push({ name: 'estimateTaskEffortAndSkills', args: { title: cleanTitle }, result });
      actionCards.push(...cards);

      let reply = `### ⏱️ Effort Estimation & Multi-Stage Plan\n\n* **Scope**: "${result.title}"\n* **Estimated Effort**: **${result.estimatedHours}h** (~${result.workingDaysApprox} working days)\n* **Priority**: **${result.priority.toUpperCase()}**\n* **Skills**: ${result.matchedSkills.map((s: any) => `\`${s.name}\``).join(', ')}\n\n#### Planned Stages:\n`;
      result.stages.forEach((st: any, idx: number) => {
        reply += `${idx + 1}. **${st.title}** — *${st.stakeholderRole}* (${st.hours}h)\n`;
      });
      return { reply, toolCalls, actionCards };
    }

    // 10. Default Organization Overview
    const { result, cards } = await this.executeNamedTool('getWorkforceOverview', {}, params.ctx);
    toolCalls.push({ name: 'getWorkforceOverview', args: {}, result });
    actionCards.push(...cards);

    return {
      reply: `### 🌐 WorkSphere Live Organization Briefing\n\n* **Active Teams**: **${result.totalTeams}**\n* **Overloaded Staff (>100%)**: **${result.overloadedEmployeesCount}**\n* **Overdue Tasks**: **${result.overdueTasksCount}**\n* **Approaching Deadlines (<48h)**: **${result.approachingDeadlineCount}**\n* **Blocked Tasks**: **${result.blockedTasksCount}**`,
      toolCalls,
      actionCards,
    };
  }

  /**
   * Main multi-turn AI Agent processing pipeline
   */
  static async processUserMessage(params: {
    userId: string;
    organizationId: string;
    message: string;
    conversationId?: string;
    userRole?: string;
    userName?: string;
  }): Promise<AiAgentResponse> {
    const { userId, organizationId, message } = params;
    const userRole = (params.userRole || 'manager').toLowerCase();
    const userName = params.userName || 'Team Member';
    const canReassign = CAN_REASSIGN_ROLES.has(userRole);

    let conversation: IAiConversation | null = null;
    if (params.conversationId) {
      conversation = await AiConversation.findOne({ _id: params.conversationId, userId });
    }

    if (!conversation) {
      const titleWords = message.trim().split(/\s+/).slice(0, 6).join(' ');
      conversation = await AiConversation.create({
        userId,
        organizationId,
        title: titleWords || 'Workforce Intelligence Session',
        messages: [],
      });
    }

    // Snapshot recent history BEFORE appending the current user message (prevents duplicate turn injection)
    const recentHistory = conversation.messages.slice(-8).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    conversation.messages.push({
      role: 'user',
      content: message,
      timestamp: new Date(),
    });

    let replyText = '';
    let toolCalls: any[] = [];
    let actionCards: AiActionCard[] = [];
    let engine: 'gemini_tools' | 'hybrid_fallback' = 'hybrid_fallback';

    if (ENV.GEMINI_API_KEY) {
      try {
        const systemInstruction = this.buildSystemInstruction({ userName, userRole });
        const geminiResult = await this.runGeminiAgentLoop({
          systemInstruction,
          pastMessages: recentHistory,
          currentMessage: message,
          ctx: { organizationId, userId, canReassign },
        });

        if (geminiResult) {
          replyText = geminiResult.reply;
          toolCalls = geminiResult.toolCalls;
          actionCards = geminiResult.actionCards;
          engine = 'gemini_tools';
        }
      } catch (err: any) {
        console.warn('[GeminiAgent] Falling back to hybrid NLU router:', err.message);
      }
    }

    if (!replyText) {
      const fallback = await this.runFallbackRouter({
        message,
        userName,
        userRole,
        ctx: { organizationId, userId, canReassign },
      });
      replyText = fallback.reply;
      toolCalls = fallback.toolCalls;
      actionCards = fallback.actionCards;
    }

    // Deduplicate action cards by title
    const seenCardTitles = new Set<string>();
    const uniqueCards = actionCards.filter((c) => {
      if (seenCardTitles.has(c.title)) return false;
      seenCardTitles.add(c.title);
      return true;
    });

    conversation.messages.push({
      role: 'model',
      content: replyText,
      timestamp: new Date(),
      toolCalls,
      actionCards: uniqueCards,
    });

    await conversation.save();

    return {
      conversationId: conversation._id.toString(),
      reply: replyText,
      toolCalls,
      actionCards: uniqueCards,
      engine,
    };
  }
}
