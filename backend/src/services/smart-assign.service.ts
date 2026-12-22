import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Task, ITask } from '../models/Task.js';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Project } from '../models/Project.js';
import { EmployeeSkill } from '../models/EmployeeSkill.js';
import '../models/Skill.js';
import { TaskAssignmentHistory } from '../models/TaskAssignmentHistory.js';
import { CapacityService } from './capacity.service.js';
import { WorkloadService } from './workload.service.js';
import { NotificationService } from './notification.service.js';
import { EmailService } from './email.service.js';
import { memoryCache } from '../utils/cache.js';
import { buildDefaultStagesForStatus } from '../utils/taskStages.js';
import { ensureTaskLeadAndManagerInvolvement } from '../utils/taskGovernance.js';
import {
  classifySpecialization,
  doesEmployeeBelongToManager,
  getSpecializationLabel,
  resolveBestManagerForEmployee,
} from '../utils/roleSpecialization.js';

export type RecommendationScope = 'my_team' | 'other_team' | 'all';

export interface SmartRecommendation {
  employeeId: string;
  employeeName: string;
  email: string;
  title: string;
  avatar?: string;
  teamId?: string;
  teamName?: string;
  managerId?: string;
  managerName?: string;
  specialization?: string;
  matchedSkills: {
    skillName: string;
    requiredProficiency: number;
    employeeProficiency: number;
  }[];
  skillMatchPercentage: number;
  currentUtilization: number;
  availableHours: number;
  postAssignmentUtilization: number;
  scores: {
    skillMatchScore: number;     // 40%
    capacityScore: number;       // 35%
    availabilityScore: number;   // 15%
    prioritySuitability: number; // 10%
    compositeScore: number;      // 0 - 100
  };
  rank: number;
  explanation: string;
  isOverCapacityRisk: boolean;
}

export interface TeamOptionSummary {
  _id: string;
  name: string;
  departmentName?: string;
}

export interface ManagerTeamOption {
  _id: string;
  name: string;
  title: string;
  departmentName?: string;
  specializationLabel: string;
  memberCount: number;
}

export interface RecommendationRequest {
  taskId?: string;
  taskTitle: string;
  departmentId?: string;
  teamId?: string;
  organizationId: string;
  scope?: RecommendationScope;
  targetTeamId?: string;
  targetManagerId?: string;
  requesterId?: string;
  requesterRole?: string;
  requesterDepartmentId?: string;
  requiredSkills: { skillId: string; minProficiency: number }[];
  priority: 'low' | 'medium' | 'high' | 'critical';
  estimatedHours: number;
  startDate: Date | string;
  dueDate: Date | string;
}

export interface RecommendationResponse {
  recommendations: SmartRecommendation[];
  scope: RecommendationScope;
  requesterRole?: string;
  selectedManagerId?: string;
  myTeams: TeamOptionSummary[];
  otherTeams: TeamOptionSummary[];
  managerTeams: ManagerTeamOption[];
}

export class SmartAssignService {
  /**
   * Flat array helper (used by AI tools)
   */
  static async getRecommendations(params: RecommendationRequest): Promise<SmartRecommendation[]> {
    const result = await SmartAssignService.getScopedRecommendations({
      ...params,
      scope: params.scope || 'all',
    });
    return result.recommendations;
  }

  /**
   * Role-aware recommendations:
   * - Manager / Team Lead portal: first shows ONLY employees in that manager/lead's role-matched team;
   *   "other_team" shows the single best candidate from another team/manager.
   * - Admin portal: first shows the selected (or task-aligned) Manager's team employees based on role specialization
   *   (e.g., Data Analyst manager -> only Data Analyst employees; other employees stay with role-matched managers);
   *   "other_team" shows the single best candidate from another manager/team.
   */
  static async getScopedRecommendations(params: RecommendationRequest): Promise<RecommendationResponse> {
    const {
      taskId,
      organizationId,
      departmentId,
      teamId,
      scope: requestedScope = 'my_team',
      targetTeamId,
      targetManagerId,
      requesterId,
      requesterRole,
      requesterDepartmentId,
      requiredSkills = [],
      priority = 'medium',
      estimatedHours = 8,
      startDate,
      dueDate,
    } = params;

    // Team Leads can assign within their own team only (cross-team dispatch belongs to Managers/Admins)
    const scope: RecommendationScope = requesterRole === 'lead' ? 'my_team' : requestedScope;

    const rawStart = new Date(startDate);
    const rawEnd = new Date(dueDate);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    // If evaluating a task whose original due date is in the past (e.g., overdue/re-opened task),
    // evaluate current live workforce capacity over a forward window matching its original span (min 7 days).
    let start = rawStart;
    let end = rawEnd;
    if (isNaN(end.getTime()) || end < todayStart) {
      const spanDays =
        !isNaN(rawStart.getTime()) && !isNaN(rawEnd.getTime()) && rawEnd >= rawStart
          ? Math.round((rawEnd.getTime() - rawStart.getTime()) / (1000 * 60 * 60 * 24))
          : 6;
      start = new Date(todayStart);
      end = new Date(todayStart);
      end.setDate(end.getDate() + Math.max(spanDays, 6));
    } else if (isNaN(start.getTime()) || start > end) {
      start = new Date(todayStart);
    }

    const [allTeams, allMemberships, allManagers, allActiveStaff, taskDoc] = await Promise.all([
      Team.find({ organizationId, isActive: true }).populate('departmentId', 'name').lean(),
      TeamMembership.find({ isActive: true }).lean(),
      User.find({ organizationId, isActive: true, role: 'manager' })
        .populate('departmentId', 'name')
        .lean(),
      User.find({ organizationId, isActive: true, role: { $in: ['employee', 'lead'] } })
        .populate('departmentId', 'name')
        .lean(),
      taskId
        ? Task.findById(taskId)
            .select('team department project title')
            .populate('project', 'managerId teamId departmentId')
            .populate('department', 'name')
            .lean()
        : Promise.resolve(null),
    ]);

    const requesterUser = requesterId
      ? await User.findById(requesterId).populate('departmentId', 'name').lean()
      : null;

    const teamInfoMap = new Map<string, TeamOptionSummary>();
    for (const t of allTeams) {
      teamInfoMap.set(t._id.toString(), {
        _id: t._id.toString(),
        name: t.name,
        departmentName: (t.departmentId as any)?.name,
      });
    }

    const membersByTeam = new Map<string, Set<string>>();
    const teamsByEmployee = new Map<string, TeamOptionSummary[]>();

    const linkUserTeam = (uId: string, tId: string) => {
      if (!membersByTeam.has(tId)) membersByTeam.set(tId, new Set());
      membersByTeam.get(tId)!.add(uId);
      const summary = teamInfoMap.get(tId);
      if (summary) {
        if (!teamsByEmployee.has(uId)) teamsByEmployee.set(uId, []);
        if (!teamsByEmployee.get(uId)!.some((x) => x._id === tId)) {
          teamsByEmployee.get(uId)!.push(summary);
        }
      }
    };

    for (const m of allMemberships) {
      linkUserTeam(m.userId.toString(), m.teamId.toString());
    }
    for (const t of allTeams) {
      if (t.leadId) {
        linkUserTeam(t.leadId.toString(), t._id.toString());
      }
    }

    // Build manager team directory using explicit managerId + role specialization matching
    const managerOptions: ManagerTeamOption[] = allManagers.map((mgr: any) => {
      const mgrSpec = classifySpecialization(mgr.title, mgr.departmentId?.name);
      const memberCount = allActiveStaff.filter(
        (emp: any) =>
          emp.role === 'employee' && doesEmployeeBelongToManager(emp, mgr, allManagers)
      ).length;
      return {
        _id: mgr._id.toString(),
        name: `${mgr.firstName} ${mgr.lastName}`.trim(),
        title: mgr.title,
        departmentName: mgr.departmentId?.name,
        specializationLabel: getSpecializationLabel(mgrSpec),
        memberCount,
      };
    });

    // Determine active Manager for Admin view (explicit targetManagerId, task role/dept specialization, or task project manager)
    let selectedManager: any = null;
    if (requesterRole === 'admin') {
      if (targetManagerId) {
        selectedManager = allManagers.find((m) => m._id.toString() === targetManagerId) || null;
      }
      if (!selectedManager) {
        const taskDeptId =
          departmentId ||
          (taskDoc?.department as any)?._id?.toString() ||
          taskDoc?.department?.toString();
        const taskSpec = classifySpecialization(
          taskDoc?.title || params.taskTitle,
          (taskDoc?.department as any)?.name
        );
        const specManager = allManagers.find(
          (m: any) => classifySpecialization(m.title, m.departmentId?.name) === taskSpec
        );
        const deptManager = allManagers.find(
          (m: any) => m.departmentId?._id?.toString() === taskDeptId
        );
        const pMgrId = (taskDoc?.project as any)?.managerId?.toString();
        const projectManager = pMgrId
          ? allManagers.find((m) => m._id.toString() === pMgrId) || null
          : null;

        selectedManager = specManager || deptManager || projectManager || allManagers[0] || null;
      }
    } else if (requesterRole === 'manager' && requesterUser) {
      selectedManager =
        allManagers.find((m) => m._id.toString() === requesterUser._id.toString()) ||
        requesterUser;
    }

    // Resolve Lead/Manager team IDs (used for Team Lead portal & external Team dropdowns)
    const myTeamIds = new Set<string>();
    if (requesterId && requesterRole === 'lead') {
      for (const t of allTeams) {
        if (t.leadId && t.leadId.toString() === requesterId) {
          myTeamIds.add(t._id.toString());
        }
      }
      for (const m of allMemberships) {
        if (m.userId.toString() === requesterId) {
          myTeamIds.add(m.teamId.toString());
        }
      }
    } else if (requesterId && requesterRole === 'manager') {
      const managedProjects = await Project.find({
        organizationId,
        managerId: requesterId,
      })
        .select('teamId')
        .lean();
      for (const p of managedProjects) {
        if (p.teamId) myTeamIds.add(p.teamId.toString());
      }
      if (selectedManager) {
        const mgrSpec = classifySpecialization(
          selectedManager.title,
          (selectedManager.departmentId as any)?.name
        );
        for (const t of allTeams) {
          const teamNameMatch = classifySpecialization(t.name, (t.departmentId as any)?.name);
          if (teamNameMatch === mgrSpec) {
            myTeamIds.add(t._id.toString());
          }
        }
      }
    } else if (requesterRole === 'admin' && selectedManager) {
      const mgrSpec = classifySpecialization(
        selectedManager.title,
        (selectedManager.departmentId as any)?.name
      );
      for (const t of allTeams) {
        const teamNameMatch = classifySpecialization(t.name, (t.departmentId as any)?.name);
        if (teamNameMatch === mgrSpec) {
          myTeamIds.add(t._id.toString());
        }
      }
    }

    const effectiveTaskTeamId = teamId || taskDoc?.team?.toString();
    if (myTeamIds.size === 0 && requesterRole === 'lead' && effectiveTaskTeamId && teamInfoMap.has(effectiveTaskTeamId)) {
      myTeamIds.add(effectiveTaskTeamId);
    }

    const myTeams: TeamOptionSummary[] = [];
    const otherTeams: TeamOptionSummary[] = [];
    for (const t of allTeams) {
      const tSummary = teamInfoMap.get(t._id.toString())!;
      if (myTeamIds.has(t._id.toString())) {
        myTeams.push(tSummary);
      } else {
        otherTeams.push(tSummary);
      }
    }

    // Filter eligible candidates strictly according to portal role & scope
    let candidateEmployees: any[] = [];

    if (scope === 'my_team') {
      if (requesterRole === 'manager' && selectedManager) {
        // Strictly show only employees aligned to this manager's role/team (e.g., Data Analyst manager -> only Data Analysts)
        candidateEmployees = allActiveStaff.filter(
          (emp: any) =>
            emp.role === 'employee' && doesEmployeeBelongToManager(emp, selectedManager, allManagers)
        );
      } else if (requesterRole === 'admin' && selectedManager) {
        // Admin sees the selected Manager's team employees (plus optional team lead if aligned)
        candidateEmployees = allActiveStaff.filter(
          (emp: any) =>
            emp.role === 'employee' && doesEmployeeBelongToManager(emp, selectedManager, allManagers)
        );
      } else if (requesterRole === 'lead' && requesterUser) {
        // Team Lead sees only their own team members matching their role specialization
        const leadSpec = classifySpecialization(
          requesterUser.title,
          (requesterUser.departmentId as any)?.name
        );
        const leadMemberIds = new Set<string>();
        for (const tId of myTeamIds) {
          membersByTeam.get(tId)?.forEach((uid) => {
            if (uid !== requesterId) leadMemberIds.add(uid);
          });
        }
        candidateEmployees = allActiveStaff.filter((emp: any) => {
          if (emp._id.toString() === requesterId) return false;
          const empSpec = classifySpecialization(emp.title, emp.departmentId?.name);
          const inLeadTeam = leadMemberIds.size > 0 ? leadMemberIds.has(emp._id.toString()) : false;
          const isExplicitReport = emp.managerId && emp.managerId.toString() === requesterId;
          if (isExplicitReport) return true;
          if (inLeadTeam) return empSpec === leadSpec;
          // If lead has no explicit TeamMembership rows yet, match same department & specialization
          const leadDeptId = (requesterUser.departmentId as any)?._id?.toString() || requesterDepartmentId;
          const empDeptId = emp.departmentId?._id?.toString() || emp.departmentId?.toString();
          return leadMemberIds.size === 0 && empDeptId === leadDeptId && empSpec === leadSpec;
        });
      } else {
        // Fallback when called without role
        candidateEmployees = allActiveStaff.filter((emp: any) => {
          const empDeptId = emp.departmentId?._id?.toString() || emp.departmentId?.toString();
          return !departmentId || empDeptId === departmentId;
        });
      }
    } else if (scope === 'other_team') {
      if (targetTeamId && teamInfoMap.has(targetTeamId)) {
        const targetMembers = membersByTeam.get(targetTeamId) || new Set<string>();
        candidateEmployees = allActiveStaff.filter(
          (emp: any) =>
            emp._id.toString() !== requesterId && targetMembers.has(emp._id.toString())
        );
        // Fallback: if selected external team lacks explicit TeamMembership entries, match by specialization/department
        if (candidateEmployees.length === 0) {
          const targetTeamDoc = allTeams.find((t: any) => t._id.toString() === targetTeamId);
          if (targetTeamDoc) {
            const tDeptId = (targetTeamDoc.departmentId as any)?._id?.toString() || targetTeamDoc.departmentId?.toString();
            const tSpec = classifySpecialization(targetTeamDoc.name, (targetTeamDoc.departmentId as any)?.name);
            candidateEmployees = allActiveStaff.filter((emp: any) => {
              if (emp._id.toString() === requesterId) return false;
              const eDeptId = emp.departmentId?._id?.toString() || emp.departmentId?.toString();
              const eSpec = classifySpecialization(emp.title, emp.departmentId?.name);
              return eSpec === tSpec || (tDeptId && eDeptId === tDeptId);
            });
          }
        }
      } else if (selectedManager) {
        // Cross-team: exclude employees belonging to the active/selected manager's team
        candidateEmployees = allActiveStaff.filter(
          (emp: any) =>
            emp._id.toString() !== requesterId &&
            !doesEmployeeBelongToManager(emp, selectedManager, allManagers)
        );
      } else if (requesterRole === 'lead' && requesterUser) {
        const leadSpec = classifySpecialization(
          requesterUser.title,
          (requesterUser.departmentId as any)?.name
        );
        const leadMemberIds = new Set<string>();
        for (const tId of myTeamIds) {
          membersByTeam.get(tId)?.forEach((uid) => leadMemberIds.add(uid));
        }
        candidateEmployees = allActiveStaff.filter((emp: any) => {
          if (emp._id.toString() === requesterId) return false;
          const empSpec = classifySpecialization(emp.title, emp.departmentId?.name);
          const inOwnTeam = leadMemberIds.has(emp._id.toString()) && empSpec === leadSpec;
          return !inOwnTeam;
        });
      } else {
        candidateEmployees = allActiveStaff;
      }
    } else {
      // 'all' scope
      candidateEmployees = departmentId
        ? allActiveStaff.filter(
            (emp: any) => (emp.departmentId?._id?.toString() || emp.departmentId?.toString()) === departmentId
          )
        : allActiveStaff;
    }

    if (candidateEmployees.length === 0) {
      return {
        recommendations: [],
        scope,
        requesterRole,
        selectedManagerId: selectedManager?._id?.toString(),
        myTeams,
        otherTeams,
        managerTeams: managerOptions,
      };
    }

    const candidateIds = candidateEmployees.map((e) => e._id);
    const employeeSkills = await EmployeeSkill.find({
      employeeId: { $in: candidateIds },
    })
      .populate('skillId')
      .lean();

    const skillsByEmp = new Map<string, any[]>();
    for (const es of employeeSkills) {
      const eId = es.employeeId.toString();
      if (!skillsByEmp.has(eId)) skillsByEmp.set(eId, []);
      skillsByEmp.get(eId)!.push(es);
    }

    const comfortableRecommendations: SmartRecommendation[] = [];
    const fallbackOverloadRecommendations: SmartRecommendation[] = [];

    for (const emp of candidateEmployees) {
      const empId = emp._id.toString();
      const cap = await CapacityService.calculateCapacity(emp._id, start, end);

      if (cap.availableCapacityHours <= 0) {
        continue;
      }

      const postPlanned = cap.plannedHours + estimatedHours;
      const postUtil =
        cap.availableCapacityHours > 0
          ? Math.round((postPlanned / cap.availableCapacityHours) * 1000) / 10
          : 999;

      const exceedsStrictCapacity = postUtil > 120 && cap.availableCapacityHours < estimatedHours * 0.5;

      // Factor 1: Skill Match (40%)
      const userSkills = skillsByEmp.get(empId) || [];
      const matchedSkillsList: any[] = [];
      let totalSkillScore = 0;

      if (requiredSkills.length > 0) {
        for (const req of requiredSkills) {
          const match = userSkills.find(
            (us) => (us.skillId?._id || us.skillId).toString() === req.skillId.toString()
          );

          if (match) {
            const skillName = match.skillId?.name || 'Skill';
            matchedSkillsList.push({
              skillName,
              requiredProficiency: req.minProficiency,
              employeeProficiency: match.proficiency,
            });
            const profRatio = Math.min(1.0, match.proficiency / req.minProficiency);
            totalSkillScore += profRatio;
          }
        }
      }

      const skillMatchRatio =
        requiredSkills.length > 0 ? totalSkillScore / requiredSkills.length : 0.85;
      const skillMatchScore = Math.min(100, Math.round(skillMatchRatio * 100));

      // Factor 2: Capacity Score (35%)
      let capacityScore = 0;
      if (postUtil <= 85) {
        capacityScore = 100 - postUtil * 0.3;
      } else if (postUtil <= 100) {
        capacityScore = 80 - (postUtil - 85) * 3;
      } else {
        capacityScore = Math.max(10, 35 - (postUtil - 100) * 2);
      }
      capacityScore = Math.min(100, Math.max(0, Math.round(capacityScore)));

      // Factor 3: Availability Score (15%)
      const workDays = cap.dailyBreakdown.filter((d) => d.scheduledHours > 0);
      const freeWorkDays = workDays.filter(
        (d) => d.availableCapacityHours > 0 && d.plannedTaskHours < d.availableCapacityHours
      );
      const availRatio = workDays.length > 0 ? freeWorkDays.length / workDays.length : 0.5;
      const availabilityScore = Math.min(100, Math.round(availRatio * 100));

      // Factor 4: Priority Suitability (10%)
      let prioritySuitability = 70;
      if (priority === 'critical' || priority === 'high') {
        const avgProf =
          matchedSkillsList.length > 0
            ? matchedSkillsList.reduce((acc, m) => acc + m.employeeProficiency, 0) / matchedSkillsList.length
            : 3;
        prioritySuitability = avgProf >= 4 ? 95 : avgProf >= 3 ? 80 : 55;
      } else {
        prioritySuitability = 85;
      }

      const compositeScore = Math.round(
        skillMatchScore * 0.4 +
          capacityScore * 0.35 +
          availabilityScore * 0.15 +
          prioritySuitability * 0.1
      );

      const empTeams = teamsByEmployee.get(empId) || [];
      const primaryTeam =
        scope === 'other_team' && targetTeamId
          ? empTeams.find((t) => t._id === targetTeamId) || empTeams[0]
          : scope === 'my_team'
          ? empTeams.find((t) => myTeamIds.has(t._id)) || empTeams[0]
          : empTeams[0];

      const empSpec = classifySpecialization(emp.title, emp.departmentId?.name);
      const resolvedMgr =
        (emp.managerId
          ? allManagers.find((m) => m._id.toString() === emp.managerId.toString())
          : null) || resolveBestManagerForEmployee(emp, allManagers);

      const resolvedMgrName = resolvedMgr
        ? `${resolvedMgr.firstName} ${resolvedMgr.lastName}`.trim()
        : undefined;

      const reasonBullets: string[] = [];
      if (resolvedMgrName) {
        reasonBullets.push(
          `Assigned to ${resolvedMgrName}'s ${getSpecializationLabel(empSpec)}${primaryTeam?.name ? ` (${primaryTeam.name})` : ''}.`
        );
      } else if (primaryTeam?.name) {
        reasonBullets.push(`Member of ${primaryTeam.name}.`);
      }
      if (requiredSkills.length > 0) {
        reasonBullets.push(
          `Matched ${matchedSkillsList.length}/${requiredSkills.length} required skill(s) (${skillMatchScore}% proficiency match).`
        );
      }
      reasonBullets.push(
        `Has ${cap.availableCapacityHours} hrs capacity available (currently ${cap.utilizationPercentage}% utilized).`
      );
      reasonBullets.push(
        `Post-assignment utilization estimated at ${postUtil}%, maintaining a ${WorkloadService.categorizeWorkload(postUtil)} workload.`
      );

      const candidateRec: SmartRecommendation = {
        employeeId: empId,
        employeeName: `${emp.firstName} ${emp.lastName}`,
        email: emp.email,
        title: emp.title,
        avatar: emp.avatar,
        teamId: primaryTeam?._id,
        teamName: primaryTeam?.name,
        managerId: resolvedMgr?._id?.toString(),
        managerName: resolvedMgrName,
        specialization: getSpecializationLabel(empSpec),
        matchedSkills: matchedSkillsList,
        skillMatchPercentage: skillMatchScore,
        currentUtilization: cap.utilizationPercentage,
        availableHours: cap.availableCapacityHours,
        postAssignmentUtilization: postUtil,
        scores: {
          skillMatchScore,
          capacityScore,
          availabilityScore,
          prioritySuitability,
          compositeScore,
        },
        rank: 0,
        explanation: exceedsStrictCapacity
          ? `${reasonBullets.join(' ')} Note: Estimated task hours (${estimatedHours}h) exceed the short window capacity (${cap.availableCapacityHours}h); consider extending the deadline.`
          : reasonBullets.join(' '),
        isOverCapacityRisk: postUtil > 100,
      };

      if (exceedsStrictCapacity) {
        fallbackOverloadRecommendations.push(candidateRec);
      } else {
        comfortableRecommendations.push(candidateRec);
      }
    }

    const recommendations =
      comfortableRecommendations.length > 0
        ? comfortableRecommendations
        : fallbackOverloadRecommendations;

    recommendations.sort((a, b) => b.scores.compositeScore - a.scores.compositeScore);

    // Show top 3 ranked candidates for both My Team / Manager Team and Another Team
    const ranked = recommendations.slice(0, 3).map((rec, idx) => ({
      ...rec,
      rank: idx + 1,
    }));

    return {
      recommendations: ranked,
      scope,
      requesterRole,
      selectedManagerId: selectedManager?._id?.toString(),
      myTeams,
      otherTeams: requesterRole === 'lead' ? [] : otherTeams,
      managerTeams: requesterRole === 'lead' ? [] : managerOptions,
    };
  }

  /**
   * Confirm assignment or manager override with full audit logging
   */
  static async confirmAssignment(options: {
    taskId: string;
    assigneeId: string;
    assignedById: string;
    wasSmartRecommended: boolean;
    recommendationScore?: number;
    recommendationExplanation?: string;
    reason?: string;
    requestOrigin?: string;
  }): Promise<ITask> {
    const [task, assigner] = await Promise.all([
      Task.findById(options.taskId),
      User.findById(options.assignedById).select('role firstName lastName').lean(),
    ]);
    if (!task) throw new Error('Task not found');

    const prevAssignee = task.assignee;
    task.assignee = new mongoose.Types.ObjectId(options.assigneeId);

    if (!task.stages || task.stages.length === 0) {
      task.stages = buildDefaultStagesForStatus(task.status) as any;
    }

    const governance = await ensureTaskLeadAndManagerInvolvement({
      organizationId: task.project ? undefined : undefined,
      taskTitle: task.title,
      projectId: task.project,
      departmentId: task.department,
      teamId: task.team,
      assigneeId: options.assigneeId,
      actorId: options.assignedById,
      actorRole: assigner?.role,
      stages: task.stages as any,
    });
    const signoffNote = governance.notes.length > 0 ? ` • ${governance.notes.join(' • ')}` : '';

    task.activityHistory.push({
      action: options.wasSmartRecommended ? 'assigned_via_smart_recommendation' : 'assigned_via_manager_override',
      performedBy: new mongoose.Types.ObjectId(options.assignedById),
      timestamp: new Date(),
      details: `${options.reason || (options.wasSmartRecommended ? 'Accepted top smart recommendation' : 'Manager manual selection')}${signoffNote}`,
    });

    await task.save();

    await TaskAssignmentHistory.create({
      taskId: task._id,
      previousAssigneeId: prevAssignee,
      newAssigneeId: options.assigneeId,
      assignedById: options.assignedById,
      reason: options.reason,
      wasSmartRecommended: options.wasSmartRecommended,
      recommendationScore: options.recommendationScore,
      recommendationExplanation: options.recommendationExplanation,
      assignedAt: new Date(),
    });

    await NotificationService.createNotification({
      recipientId: options.assigneeId,
      type: 'task_assigned',
      title: options.wasSmartRecommended ? 'Task Assigned via Smart Match' : 'Task Assigned',
      message: `You were assigned task "${task.title}" (${task.key})`,
      entityId: task._id.toString(),
      entityType: 'task',
    });

    EmailService.notifyTaskAssignment(
      task,
      options.assigneeId,
      options.assignedById,
      options.requestOrigin
    ).catch(console.error);
    memoryCache.flush();

    return task;
  }
}
