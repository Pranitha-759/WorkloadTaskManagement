import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { User } from '../models/User.js';
import { Department } from '../models/Department.js';
import { Centre } from '../models/Centre.js';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Leave } from '../models/Leave.js';
import { Timesheet } from '../models/Timesheet.js';
import { CapacityService } from '../services/capacity.service.js';
import { WorkloadService } from '../services/workload.service.js';
import { memoryCache } from '../utils/cache.js';
import { enrichTaskWithStages } from '../utils/taskStages.js';
import { getLeadTeamScope, resolveRoleTaskScope } from '../utils/leadScope.js';

function computeTaskProgress(t: any): number {
  return enrichTaskWithStages(t).progress;
}

export class DashboardController {
  static async getDashboardStats(req: AuthRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const orgId = new mongoose.Types.ObjectId(user.organizationId);
      const now = new Date();
      const mondayOffset = (now.getDay() + 6) % 7;
      const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - mondayOffset);
      startOfWeek.setHours(0, 0, 0, 0);
      const endOfWeek = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + 6);
      endOfWeek.setHours(23, 59, 59, 999);

      // Fast In-Memory Cache Check (1ms instant response)
      const scopeParam =
        req.query.scope === 'all' ? 'all' : req.query.scope === 'mine' ? 'mine' : 'team';
      const cacheKey = `dash_stats:${user.role}:${user._id}:${scopeParam}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }

      if (user.role === 'admin' || user.role === 'visitor') {
        // --- Admin & Visitor Read-Only Overview Dashboard Stats ---
        const [
          totalEmployees,
          totalCentres,
          totalDepartments,
          totalTeams,
          totalProjects,
          allTaskStats,
          recentTasksRaw,
          depts,
          userDeptCounts,
          pendingTimesheets,
          pendingLeaves,
        ] = await Promise.all([
          User.countDocuments({ organizationId: orgId, isActive: true }),
          Centre.countDocuments({ organizationId: orgId, isActive: true }),
          Department.countDocuments({ organizationId: orgId, isActive: true }),
          Team.countDocuments({ organizationId: orgId, isActive: true }),
          Project.countDocuments({ organizationId: orgId }),
          Task.find().select('status dueDate department').lean(),
          Task.find()
            .select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory')
            .populate('assignee', 'firstName lastName email avatar title')
            .populate('creator', 'firstName lastName email role')
            .populate('project', 'title key')
            .populate('department', 'name')
            .sort({ updatedAt: -1 })
            .limit(100)
            .lean(),
          Department.find({ organizationId: orgId, isActive: true }).lean(),
          User.aggregate([
            { $match: { organizationId: orgId, isActive: true, departmentId: { $ne: null } } },
            { $group: { _id: '$departmentId', count: { $sum: 1 } } },
          ]),
          Timesheet.countDocuments({ status: 'submitted' }),
          Leave.countDocuments({ status: 'pending' }),
        ]);

        const completedTasks = allTaskStats.filter((t) => t.status === 'completed').length;
        const activeTasks = allTaskStats.filter((t) => ['todo', 'in_progress', 'under_review', 'blocked'].includes(t.status)).length;
        const overdueTasks = allTaskStats.filter((t) => t.status !== 'completed' && new Date(t.dueDate) < new Date()).length;

        // In-memory department metrics aggregation without sequential DB hits
        const deptCountMap = new Map(userDeptCounts.map((u: any) => [u._id.toString(), u.count]));
        const deptMetrics = depts.map((d) => {
          const dTasks = allTaskStats.filter((t) => t.department?.toString() === d._id.toString());
          return {
            departmentId: d._id,
            name: d.name,
            memberCount: deptCountMap.get(d._id.toString()) || 0,
            totalTasks: dTasks.length,
            activeTasks: dTasks.filter((t) => t.status !== 'completed').length,
          };
        });

        const recentTasksWithProgress = recentTasksRaw.map((t) => enrichTaskWithStages(t));

        const responseData = {
          success: true,
          role: user.role,
          readOnly: user.role === 'visitor',
          data: {
            overview: {
              totalEmployees,
              totalCentres,
              totalDepartments,
              totalTeams,
              totalProjects,
              totalTasks: allTaskStats.length,
              completedTasks,
              activeTasks,
              overdueTasks,
              pendingTimesheets,
              pendingLeaves,
            },
            departmentBreakdown: deptMetrics,
            recentTasks: recentTasksWithProgress,
          },
        };
        memoryCache.set(cacheKey, responseData, 60);
        res.status(200).json(responseData);
        return;
      }

      if (user.role === 'manager') {
        // --- Manager Dashboard Stats (Supports 'team' default or 'all' portal-wide view) ---
        const userDeptId = user.departmentId ? new mongoose.Types.ObjectId(user.departmentId) : undefined;
        const roleScope = await resolveRoleTaskScope(user);
        const managerMemberObjIds = roleScope.memberIds.map((id) => new mongoose.Types.ObjectId(id));
        const isAllPortalScope = scopeParam === 'all';
        const orgProjectIds = isAllPortalScope
          ? await Project.find({ organizationId: orgId }).distinct('_id')
          : [];
        const activeTaskFilter = isAllPortalScope
          ? { project: { $in: orgProjectIds } }
          : roleScope.taskFilter || {};

        const [
          teamMembers,
          activeProjects,
          allTaskStats,
          recentTasksRaw,
          upcomingDeadlinesRaw,
          pendingTimesheets,
          pendingLeaves,
        ] = await Promise.all([
          User.find({ _id: { $in: managerMemberObjIds }, isActive: true }).lean(),
          Project.find(
            isAllPortalScope
              ? { organizationId: orgId, status: { $ne: 'completed' } }
              : {
                  organizationId: orgId,
                  status: { $ne: 'completed' },
                  ...(roleScope.projectIds.length > 0
                    ? { _id: { $in: roleScope.projectIds.map((id) => new mongoose.Types.ObjectId(id)) } }
                    : { managerId: new mongoose.Types.ObjectId(user._id) }),
                }
          ).lean(),
          Task.find(activeTaskFilter).select('status dueDate').lean(),
          Task.find(activeTaskFilter)
            .select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory')
            .sort({ updatedAt: -1 })
            .limit(isAllPortalScope ? 100 : 30)
            .populate('assignee', 'firstName lastName email avatar title')
            .populate('creator', 'firstName lastName email role')
            .populate('project', 'title key')
            .populate('department', 'name')
            .lean(),
          Task.find({
            $and: [activeTaskFilter, { status: { $ne: 'completed' } }],
          })
            .select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory')
            .sort({ dueDate: 1 })
            .limit(isAllPortalScope ? 25 : 15)
            .populate('assignee', 'firstName lastName email avatar title')
            .populate('creator', 'firstName lastName email role')
            .populate('project', 'title key')
            .lean(),
          Timesheet.countDocuments({ status: 'submitted', employeeId: { $in: managerMemberObjIds } }),
          Leave.countDocuments({ status: 'pending', employeeId: { $in: managerMemberObjIds } }),
        ]);

        const completedTasks = allTaskStats.filter((t) => t.status === 'completed').length;
        const overdueTasks = allTaskStats.filter((t) => t.status !== 'completed' && new Date(t.dueDate) < new Date()).length;

        // Single batch capacity calculation instead of N+1 sequential per-member calls
        const heatmap = await WorkloadService.getWorkloadHeatmap({
          organizationId: user.organizationId.toString(),
          departmentId: userDeptId?.toString(),
          startDate: startOfWeek,
          endDate: endOfWeek,
        });
        const underutilized = heatmap.summary.underutilizedCount;
        const balanced = heatmap.summary.balancedCount;
        const nearCapacity = heatmap.summary.nearCapacityCount;
        const overloaded = heatmap.summary.overloadedCount;
        const avgUtilization = heatmap.summary.averageUtilization;

        const recentTasks = recentTasksRaw.map((t) => enrichTaskWithStages(t));

        const upcomingDeadlines = upcomingDeadlinesRaw.map((t) => enrichTaskWithStages(t));

        const responseData = {
          success: true,
          role: 'manager',
          data: {
            overview: {
              teamMembersCount: teamMembers.length,
              activeProjectsCount: activeProjects.length,
              assignedTasksCount: allTaskStats.length,
              completedTasksCount: completedTasks,
              overdueTasksCount: overdueTasks,
              avgUtilization,
              overloadedEmployeesCount: overloaded,
              underutilizedEmployeesCount: underutilized,
              balancedEmployeesCount: balanced,
              nearCapacityEmployeesCount: nearCapacity,
              pendingTimesheetsCount: pendingTimesheets,
              pendingLeavesCount: pendingLeaves,
            },
            projects: activeProjects,
            recentTasks,
            upcomingDeadlines,
            taskScope: scopeParam,
          },
        };
        memoryCache.set(cacheKey, responseData, 60);
        res.status(200).json(responseData);
        return;
      }

      if (user.role === 'lead') {
        // --- Team Lead Dashboard Stats (Supports 'mine', 'team' default, or 'all' portal-wide view) ---
        const roleScope = await resolveRoleTaskScope(user);
        const teamObjectIds = roleScope.teamIds.map((id) => new mongoose.Types.ObjectId(id));
        const memberObjectIds = roleScope.memberIds.map((id) => new mongoose.Types.ObjectId(id));
        const isAllPortalScope = scopeParam === 'all';
        const isMineScope = scopeParam === 'mine';
        const leadObjId = new mongoose.Types.ObjectId(user._id);
        const orgProjectIds = isAllPortalScope
          ? await Project.find({ organizationId: orgId }).distinct('_id')
          : [];
        const activeLeadTaskFilter = isAllPortalScope
          ? { project: { $in: orgProjectIds } }
          : isMineScope
          ? {
              $and: [
                ...(roleScope.taskFilter ? [roleScope.taskFilter] : []),
                { $or: [{ assignee: leadObjId }, { 'stages.assignee': leadObjId }] },
              ],
            }
          : roleScope.taskFilter || {};

        const [teamMembers, scopedTasks, pendingTimesheets, supervisedTeams, scopedProjects] = await Promise.all([
          User.find({ _id: { $in: memberObjectIds }, isActive: true })
            .select('firstName lastName title avatar email role')
            .sort({ firstName: 1 })
            .lean(),
          Task.find(activeLeadTaskFilter)
            .select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory')
            .populate('assignee', 'firstName lastName avatar email title')
            .populate('creator', 'firstName lastName email role')
            .populate('project', 'title key')
            .sort({ updatedAt: -1 })
            .limit(isAllPortalScope ? 100 : 50)
            .lean(),
          Timesheet.countDocuments({ status: 'submitted', employeeId: { $in: memberObjectIds } }),
          teamObjectIds.length > 0
            ? Team.find({ _id: { $in: teamObjectIds }, isActive: true }).select('name').lean()
            : Promise.resolve([]),
          Project.find(
            isAllPortalScope
              ? { organizationId: orgId, status: { $ne: 'completed' } }
              : roleScope.projectIds.length > 0
              ? { _id: { $in: roleScope.projectIds.map((id) => new mongoose.Types.ObjectId(id)) }, status: { $ne: 'completed' } }
              : { organizationId: orgId, status: { $ne: 'completed' }, teamId: { $in: teamObjectIds } }
          )
            .select('title key status')
            .lean(),
        ]);

        const tasksWithProgress = scopedTasks.map((t) => enrichTaskWithStages(t));

        const activeTasks = tasksWithProgress.filter((t) =>
          ['todo', 'in_progress', 'under_review', 'blocked'].includes(t.status)
        );
        const blockedTasks = tasksWithProgress.filter((t) => t.status === 'blocked');
        const overdueTasks = tasksWithProgress.filter(
          (t) => t.status !== 'completed' && new Date(t.dueDate) < new Date()
        );

        const responseData = {
          success: true,
          role: 'lead',
          data: {
            overview: {
              membersCount: teamMembers.length,
              totalTasksCount: scopedTasks.length,
              activeTasksCount: activeTasks.length,
              blockedTasksCount: blockedTasks.length,
              overdueTasksCount: overdueTasks.length,
              pendingTimesheetsCount: pendingTimesheets,
            },
            supervisedTeamNames: supervisedTeams.map((t: any) => t.name),
            teamMembers,
            projects: scopedProjects,
            blockedTasks,
            activeTasks: isAllPortalScope || isMineScope ? tasksWithProgress : activeTasks.slice(0, 15),
            taskScope: scopeParam,
          },
        };
        memoryCache.set(cacheKey, responseData, 60);
        res.status(200).json(responseData);
        return;
      }

      // --- Employee Dashboard Stats ---
      const userId = new mongoose.Types.ObjectId(user._id);
      const [myTasksRaw, myLeaves, capacity] = await Promise.all([
        Task.find({ $or: [{ assignee: userId }, { 'stages.assignee': userId }] })
          .select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory')
          .populate('project', 'title key')
          .populate('creator', 'firstName lastName email role')
          .populate('stages.assignee', 'firstName lastName avatar title role')
          .sort({ dueDate: 1 })
          .lean(),
        Leave.find({ employeeId: userId }).sort({ startDate: -1 }).limit(5).lean(),
        CapacityService.calculateCapacity(userId, startOfWeek, endOfWeek),
      ]);

      const myTasks = myTasksRaw.map((t) => enrichTaskWithStages(t));

      const pendingTasks = myTasks.filter((t) => t.status === 'todo');
      const inProgressTasks = myTasks.filter((t) => t.status === 'in_progress');
      const underReviewTasks = myTasks.filter((t) => t.status === 'under_review');
      const completedTasks = myTasks.filter((t) => t.status === 'completed');
      const upcomingDeadlines = myTasks.filter((t) => t.status !== 'completed' && new Date(t.dueDate) >= new Date()).slice(0, 5);

      // Timesheet logged today
      const todayStr = new Date().toISOString().split('T')[0];
      const todayStart = new Date(todayStr);
      const todayEnd = new Date(todayStr);
      todayEnd.setHours(23, 59, 59, 999);

      const [todayTimesheets, weekTimesheets] = await Promise.all([
        Timesheet.find({ employeeId: userId, date: { $gte: todayStart, $lte: todayEnd } }).lean(),
        Timesheet.find({ employeeId: userId, date: { $gte: startOfWeek, $lte: endOfWeek } }).lean(),
      ]);

      const dailyLoggedHours = todayTimesheets.reduce((acc, t) => acc + t.hoursLogged, 0);
      const weeklyLoggedHours = weekTimesheets.reduce((acc, t) => acc + t.hoursLogged, 0);

      const responseData = {
        success: true,
        role: 'employee',
        data: {
          overview: {
            totalTasksCount: myTasks.length,
            pendingTasksCount: pendingTasks.length,
            inProgressTasksCount: inProgressTasks.length,
            underReviewTasksCount: underReviewTasks.length,
            completedTasksCount: completedTasks.length,
            dailyLoggedHours: Math.round(dailyLoggedHours * 10) / 10,
            weeklyLoggedHours: Math.round(weeklyLoggedHours * 10) / 10,
            utilizationPercentage: capacity.utilizationPercentage,
            availableCapacityHours: capacity.availableCapacityHours,
            workloadLevel: WorkloadService.categorizeWorkload(capacity.utilizationPercentage),
          },
          myTasks,
          upcomingDeadlines,
          recentLeaves: myLeaves,
          dailySchedule: capacity.dailyBreakdown,
        },
      };
      memoryCache.set(cacheKey, responseData, 60);
      res.status(200).json(responseData);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

