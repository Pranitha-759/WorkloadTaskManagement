import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { Organization } from '../models/Organization.js';
import { Centre } from '../models/Centre.js';
import { Department } from '../models/Department.js';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { User } from '../models/User.js';
import { Task } from '../models/Task.js';
import { memoryCache } from '../utils/cache.js';
import { classifySpecialization, getSpecializationLabel, resolveBestManagerForEmployee } from '../utils/roleSpecialization.js';

export class OrganizationController {
  static async getOrganization(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const org = await Organization.findById(orgId).lean();
      res.status(200).json({ success: true, data: org });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getCentres(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const cacheKey = `centres_list:${orgId}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }
      const centres = await Centre.find({ organizationId: orgId, isActive: true })
        .populate('headId', 'firstName lastName email')
        .lean();
      const payload = { success: true, data: centres };
      memoryCache.set(cacheKey, payload, 120);
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getCentresSummary(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const cacheKey = `centres_summary:${orgId}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }

      const [org, centres, departments, users, tasks] = await Promise.all([
        Organization.findById(orgId).select('workingSchedule').lean(),
        Centre.find({ organizationId: orgId, isActive: true })
          .populate('headId', 'firstName lastName email')
          .lean(),
        Department.find({ organizationId: orgId, isActive: true }).lean(),
        User.find({ organizationId: orgId, isActive: true })
          .select('firstName lastName email role title departmentId centreId avatar workingHoursPerDay')
          .lean(),
        Task.find({ status: { $in: ['todo', 'in_progress', 'under_review', 'blocked'] } })
          .select('assignee estimatedHours remainingHours')
          .lean(),
      ]);

      const deptMap = Object.fromEntries(departments.map((d) => [d._id.toString(), d.name]));
      const defaultDailyHours = org?.workingSchedule?.standardDailyHours || 8.5;
      const workingDaysCount = org?.workingSchedule?.workDays?.length || org?.workingSchedule?.workingDaysPerWeek || 6;

      const centresWithDetails = centres.map((c) => {
        const centreUsers = users.filter((u) => u.centreId?.toString() === c._id.toString());
        const centreDepts = departments.filter((d) => d.centreId?.toString() === c._id.toString());

        const employees = centreUsers.map((u) => {
          const userTasks = tasks.filter((t) => t.assignee?.toString() === u._id.toString());
          const plannedHours = userTasks.reduce((sum, t) => sum + (t.remainingHours ?? t.estimatedHours ?? 0), 0);
          const weeklyCapacity = Math.round((u.workingHoursPerDay || defaultDailyHours) * workingDaysCount * 10) / 10;
          const utilization = weeklyCapacity > 0 ? Math.round((plannedHours / weeklyCapacity) * 100) : 0;

          return {
            _id: u._id,
            firstName: u.firstName,
            lastName: u.lastName,
            fullName: `${u.firstName} ${u.lastName}`.trim(),
            email: u.email,
            role: u.role,
            title: u.title,
            departmentId: u.departmentId,
            departmentName: u.departmentId ? deptMap[u.departmentId.toString()] || 'General' : 'General',
            avatar: u.avatar,
            activeTasksCount: userTasks.length,
            plannedHours,
            weeklyCapacity,
            utilization,
            status:
              utilization > 100
                ? 'Overloaded'
                : utilization >= 80
                ? 'Near Capacity'
                : utilization >= 60
                ? 'Balanced'
                : 'High Capacity',
          };
        });

        const totalActiveTasks = employees.reduce((sum, e) => sum + e.activeTasksCount, 0);
        const avgUtilization =
          employees.length > 0
            ? Math.round(employees.reduce((sum, e) => sum + e.utilization, 0) / employees.length)
            : 0;

        return {
          ...c,
          totalEmployees: employees.length,
          departmentsCount: centreDepts.length,
          departments: centreDepts.map((d) => ({ _id: d._id, name: d.name })),
          totalActiveTasks,
          avgUtilization,
          employees,
        };
      });

      const payload = { success: true, count: centresWithDetails.length, data: centresWithDetails };
      memoryCache.set(cacheKey, payload, 60);
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createCentre(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const centre = await Centre.create({ ...req.body, organizationId: orgId });
      memoryCache.flush();
      res.status(201).json({ success: true, data: centre });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getDepartments(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { centreId } = req.query;
      const cacheKey = `departments_list:${orgId}:${centreId || ''}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }
      const query: any = { organizationId: orgId, isActive: true };
      if (centreId) query.centreId = centreId;

      const departments = await Department.find(query)
        .populate('centreId', 'name location')
        .populate('managerId', 'firstName lastName email title')
        .lean();

      const payload = { success: true, data: departments };
      memoryCache.set(cacheKey, payload, 120);
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createDepartment(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const department = await Department.create({ ...req.body, organizationId: orgId });
      memoryCache.flush();
      res.status(201).json({ success: true, data: department });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getTeams(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { departmentId, centreId } = req.query;
      const cacheKey = `teams_list:${orgId}:${departmentId || ''}:${centreId || ''}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }
      const query: any = { organizationId: orgId, isActive: true };
      if (departmentId) query.departmentId = departmentId;
      if (centreId) query.centreId = centreId;

      const teams = await Team.find(query)
        .populate('departmentId', 'name')
        .populate('leadId', 'firstName lastName email title avatar')
        .lean();

      const payload = { success: true, data: teams };
      memoryCache.set(cacheKey, payload, 120);
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createTeam(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const team = await Team.create({ ...req.body, organizationId: orgId });
      memoryCache.flush();
      res.status(201).json({ success: true, data: team });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getHierarchy(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const cacheKey = `org_hierarchy:${orgId}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }

      const [org, centres, departments, teams, users, memberships] = await Promise.all([
        Organization.findById(orgId).lean(),
        Centre.find({ organizationId: orgId, isActive: true }).populate('headId', 'firstName lastName email').lean(),
        Department.find({ organizationId: orgId, isActive: true }).populate('managerId', 'firstName lastName email title').lean(),
        Team.find({ organizationId: orgId, isActive: true }).populate('leadId', 'firstName lastName email title avatar').lean(),
        User.find({ organizationId: orgId, isActive: true })
          .select('firstName lastName email role title departmentId centreId managerId avatar workingHoursPerDay')
          .populate('managerId', 'firstName lastName email title')
          .lean(),
        TeamMembership.find({ isActive: true })
          .populate('userId', 'firstName lastName email title avatar departmentId')
          .populate('teamId', 'name departmentId')
          .lean(),
      ]);

      // Calculate multi-team matrix memberships per user
      const userTeamCounts = new Map<string, Array<{ teamName: string; allocationPercentage: number; roleInTeam: string }>>();
      for (const m of memberships) {
        const uId = (m.userId as any)?._id?.toString() || (m.userId as any)?.toString();
        if (!uId) continue;
        if (!userTeamCounts.has(uId)) userTeamCounts.set(uId, []);
        userTeamCounts.get(uId)!.push({
          teamName: (m.teamId as any)?.name || 'Team',
          allocationPercentage: m.allocationPercentage,
          roleInTeam: m.roleInTeam,
        });
      }

      // Construct nested hierarchy tree: Org -> Centres -> Departments -> Teams -> Members
      const hierarchy = {
        _id: org?._id,
        name: org?.name || 'Organization',
        workingSchedule: org?.workingSchedule,
        totalEmployees: users.length,
        totalCentres: centres.length,
        totalDepartments: departments.length,
        totalTeams: teams.length,
        centres: centres.map((c) => {
          const centreDepts = departments.filter((d) => d.centreId?.toString() === c._id.toString());
          const centreUsers = users.filter((u) => u.centreId?.toString() === c._id.toString());
          return {
            _id: c._id,
            name: c.name,
            location: c.location,
            head: c.headId,
            employeeCount: centreUsers.length,
            departments: centreDepts.map((d) => {
              const deptTeams = teams.filter((t) => t.departmentId?.toString() === d._id.toString());
              const deptUsers = users.filter((u) => u.departmentId?.toString() === d._id.toString());
              return {
                _id: d._id,
                name: d.name,
                manager: d.managerId,
                employeeCount: deptUsers.length,
                teams: deptTeams.map((t) => {
                  const teamMembers = memberships
                    .filter((m) => m.teamId && (m.teamId as any)._id?.toString() === t._id.toString() || (m.teamId as any)?.toString() === t._id.toString())
                    .map((m) => {
                      const u = m.userId as any;
                      const uIdStr = u?._id?.toString() || '';
                      const multiTeams = userTeamCounts.get(uIdStr) || [];
                      return {
                        _id: u?._id,
                        firstName: u?.firstName,
                        lastName: u?.lastName,
                        fullName: u ? `${u.firstName} ${u.lastName}`.trim() : 'Unknown',
                        email: u?.email,
                        title: u?.title,
                        avatar: u?.avatar,
                        roleInTeam: m.roleInTeam,
                        allocationPercentage: m.allocationPercentage,
                        isMultiTeam: multiTeams.length > 1,
                        matrixTeams: multiTeams,
                      };
                    });
                  return {
                    _id: t._id,
                    name: t.name,
                    lead: t.leadId,
                    memberCount: teamMembers.length,
                    members: teamMembers,
                  };
                }),
                directMembers: deptUsers.map((u) => ({
                  ...u,
                  fullName: `${u.firstName} ${u.lastName}`.trim(),
                  isMultiTeam: (userTeamCounts.get(u._id.toString()) || []).length > 1,
                  matrixTeams: userTeamCounts.get(u._id.toString()) || [],
                })),
              };
            }),
          };
        }),
      };

      const payload = { success: true, data: hierarchy };
      memoryCache.set(cacheKey, payload, 60);
      res.status(200).json(payload);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * Unified Project Team Tree:
   * 1 Overall Team Manager (Admin/CTO) -> All Managers -> Team Leads & Assigned Employees (with full details)
   */
  static async getTeamTree(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const cacheKey = `org_team_tree:${orgId}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }

      const [org, users, teams, memberships, tasks] = await Promise.all([
        Organization.findById(orgId).lean(),
        User.find({ organizationId: orgId, isActive: true })
          .select('firstName lastName email role title departmentId centreId managerId avatar workingHoursPerDay')
          .populate('departmentId', 'name')
          .populate('centreId', 'name location')
          .sort({ firstName: 1, lastName: 1 })
          .lean(),
        Team.find({ organizationId: orgId, isActive: true })
          .populate('departmentId', 'name')
          .populate('leadId', 'firstName lastName email title avatar')
          .lean(),
        TeamMembership.find({ isActive: true }).populate('teamId', 'name').lean(),
        Task.find({ status: { $ne: 'cancelled' } })
          .select('key title status priority assignee dueDate')
          .lean(),
      ]);

      const overallAdmin = users.find((u) => u.role === 'admin') || users[0] || null;
      const managers = users.filter((u) => u.role === 'manager');
      const leads = users.filter((u) => u.role === 'lead');
      const employees = users.filter((u) => u.role === 'employee');

      const teamNamesByUser = new Map<string, string[]>();
      for (const m of memberships) {
        const uId = m.userId?.toString();
        const tName = (m.teamId as any)?.name;
        if (!uId || !tName) continue;
        if (!teamNamesByUser.has(uId)) teamNamesByUser.set(uId, []);
        if (!teamNamesByUser.get(uId)!.includes(tName)) {
          teamNamesByUser.get(uId)!.push(tName);
        }
      }

      const tasksByAssignee = new Map<string, any[]>();
      for (const tk of tasks) {
        const aId = tk.assignee?.toString();
        if (!aId) continue;
        if (!tasksByAssignee.has(aId)) tasksByAssignee.set(aId, []);
        tasksByAssignee.get(aId)!.push(tk);
      }

      const formatMemberNode = (u: any) => {
        const uId = u._id.toString();
        const userTasks = tasksByAssignee.get(uId) || [];
        const activeList = userTasks.filter((t) =>
          ['todo', 'in_progress', 'under_review', 'blocked'].includes(t.status)
        );
        const completedCount = userTasks.filter((t) => t.status === 'completed').length;
        const ledTeamNames = teams
          .filter((t) => (t.leadId as any)?._id?.toString() === uId)
          .map((t) => t.name);
        const mergedTeams = Array.from(new Set([...(teamNamesByUser.get(uId) || []), ...ledTeamNames]));

        return {
          _id: uId,
          fullName: `${u.firstName || ''} ${u.lastName || ''}`.trim(),
          email: u.email,
          role: u.role,
          title: u.title,
          avatar: u.avatar,
          departmentName: (u.departmentId as any)?.name || 'General',
          branchName: (u.centreId as any)?.name || (u.centreId as any)?.location || 'Headquarters',
          workingHoursPerDay: u.workingHoursPerDay || 8.5,
          teamNames: mergedTeams,
          activeTasksCount: activeList.length,
          completedTasksCount: completedCount,
          activeTasks: activeList.slice(0, 6).map((t) => ({
            _id: t._id.toString(),
            key: t.key,
            title: t.title,
            status: t.status,
            priority: t.priority,
            dueDate: t.dueDate,
          })),
        };
      };

      const resolveParentManagerId = (u: any): string | null => {
        if (u.managerId && managers.some((m) => m._id.toString() === u.managerId.toString())) {
          return u.managerId.toString();
        }
        const best = resolveBestManagerForEmployee(u, managers);
        return best?._id?.toString() || managers[0]?._id?.toString() || null;
      };

      const managerNodes = managers.map((mgr) => {
        const mgrId = mgr._id.toString();
        const mgrSpec = classifySpecialization(mgr.title, (mgr.departmentId as any)?.name);

        const assignedLeads = leads
          .filter((l) => resolveParentManagerId(l) === mgrId)
          .map(formatMemberNode);

        const assignedEmployees = employees
          .filter((e) => resolveParentManagerId(e) === mgrId)
          .map(formatMemberNode);

        const assignedTeams = teams
          .filter((t) => {
            const leadId = (t.leadId as any)?._id?.toString();
            const deptId = (t.departmentId as any)?._id?.toString();
            const mgrDeptId = (mgr.departmentId as any)?._id?.toString();
            if (leadId && assignedLeads.some((l) => l._id === leadId)) return true;
            if (deptId && mgrDeptId && deptId === mgrDeptId) return true;
            return classifySpecialization(t.name, (t.departmentId as any)?.name) === mgrSpec;
          })
          .map((t) => ({
            _id: t._id.toString(),
            name: t.name,
            leadName: t.leadId
              ? `${(t.leadId as any).firstName} ${(t.leadId as any).lastName}`.trim()
              : undefined,
          }));

        const allTeamMemberActiveTasks = [...assignedLeads, ...assignedEmployees].reduce(
          (sum, member) => sum + member.activeTasksCount,
          0
        );

        return {
          ...formatMemberNode(mgr),
          specializationLabel: getSpecializationLabel(mgrSpec),
          assignedLeadsCount: assignedLeads.length,
          assignedEmployeesCount: assignedEmployees.length,
          totalUnderManager: assignedLeads.length + assignedEmployees.length,
          teamActiveTasksCount: allTeamMemberActiveTasks,
          teams: assignedTeams,
          leads: assignedLeads,
          members: assignedEmployees,
        };
      });

      const responseData = {
        success: true,
        data: {
          projectTitle: org?.name || 'WorkSphere Enterprise Operations',
          overallManager: overallAdmin ? formatMemberNode(overallAdmin) : null,
          summary: {
            totalManagers: managerNodes.length,
            totalLeads: leads.length,
            totalEmployees: employees.length,
            totalStaff: users.length,
            totalTeams: teams.length,
          },
          managers: managerNodes,
        },
      };

      memoryCache.set(cacheKey, responseData, 60);
      res.status(200).json(responseData);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

