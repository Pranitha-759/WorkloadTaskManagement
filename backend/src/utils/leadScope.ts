import mongoose from 'mongoose';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { resolveBestManagerForEmployee } from './roleSpecialization.js';

export interface LeadTeamScope {
  teamIds: string[];
  memberUserIds: string[];
}

export interface RoleTaskScope {
  role: string;
  memberIds: string[];
  teamIds: string[];
  projectIds: string[];
  taskFilter: any | null; // null = unrestricted org visibility (admin/visitor)
}

/**
 * Resolves the team IDs and member user IDs supervised by a Team Lead.
 * Includes the Team Lead themselves and falls back to their department peers if no TeamMembership rows exist.
 */
export async function getLeadTeamScope(
  leadUserId: string,
  organizationId?: string,
  departmentId?: string
): Promise<LeadTeamScope> {
  const [ledTeams, memberships] = await Promise.all([
    Team.find({ leadId: leadUserId, isActive: true }).select('_id').lean(),
    TeamMembership.find({ userId: leadUserId, isActive: true }).select('teamId').lean(),
  ]);

  const teamIdSet = new Set<string>();
  for (const t of ledTeams) teamIdSet.add(t._id.toString());
  for (const m of memberships) teamIdSet.add(m.teamId.toString());

  const teamIds = Array.from(teamIdSet);
  const memberIdSet = new Set<string>([leadUserId]);

  if (teamIds.length > 0) {
    const teamMemberships = await TeamMembership.find({
      teamId: { $in: teamIds },
      isActive: true,
    })
      .select('userId')
      .lean();
    for (const tm of teamMemberships) {
      memberIdSet.add(tm.userId.toString());
    }
  } else if (organizationId && departmentId) {
    const deptPeers = await User.find({
      organizationId,
      departmentId,
      role: { $in: ['employee', 'lead'] },
      isActive: true,
    })
      .select('_id')
      .lean();
    for (const u of deptPeers) {
      memberIdSet.add(u._id.toString());
    }
  }

  return {
    teamIds,
    memberUserIds: Array.from(memberIdSet),
  };
}

/**
 * Resolves the active Manager's direct + role-matched reporting staff IDs, teams, and projects.
 */
export async function getManagerTeamScope(
  managerId: string,
  organizationId?: string,
  departmentId?: string
): Promise<{ memberIds: string[]; teamIds: string[]; projectIds: string[] }> {
  const orgFilter: any = { isActive: true };
  if (organizationId) orgFilter.organizationId = organizationId;

  const [orgUsers, teams, projects] = await Promise.all([
    User.find(orgFilter)
      .select('_id role title managerId departmentId')
      .populate('departmentId', 'name')
      .lean(),
    Team.find({ ...(organizationId ? { organizationId } : {}), isActive: true })
      .select('_id departmentId leadId')
      .lean(),
    Project.find({ ...(organizationId ? { organizationId } : {}), managerId })
      .select('_id')
      .lean(),
  ]);

  const managers = orgUsers.filter((u: any) => u.role === 'manager');
  const memberSet = new Set<string>([managerId]);

  for (const u of orgUsers) {
    if (u.role === 'admin' || u._id.toString() === managerId) continue;
    if (u.managerId) {
      if (u.managerId.toString() === managerId) memberSet.add(u._id.toString());
      continue;
    }
    if (u.role === 'employee' || u.role === 'lead') {
      const best = resolveBestManagerForEmployee(u, managers);
      if (best && best._id.toString() === managerId) {
        memberSet.add(u._id.toString());
      }
    }
  }

  const teamSet = new Set<string>();
  for (const t of teams) {
    if (
      (departmentId && t.departmentId?.toString() === departmentId) ||
      (t.leadId && memberSet.has(t.leadId.toString()))
    ) {
      teamSet.add(t._id.toString());
    }
  }

  return {
    memberIds: Array.from(memberSet),
    teamIds: Array.from(teamSet),
    projectIds: projects.map((p: any) => p._id.toString()),
  };
}

/**
 * Resolves strict role-scoped Task Board / Dashboard visibility:
 * - Admin / Visitor: full org visibility (taskFilter = null)
 * - Employee: tasks assigned to the employee or any stage owned by them
 * - Manager: tasks assigned to their team/reporting staff, or unassigned tasks in their project/team/dept
 * - Team Lead: tasks assigned to their supervised team (or their Manager's team when sole lead),
 *   or unassigned tasks in their team/project/dept
 */
export async function resolveRoleTaskScope(user?: {
  _id?: string;
  role?: string;
  organizationId?: string;
  departmentId?: string;
}): Promise<RoleTaskScope> {
  if (!user?._id) {
    return { role: 'anonymous', memberIds: [], teamIds: [], projectIds: [], taskFilter: { _id: null } };
  }

  const userId = String(user._id);
  const role = user.role || 'employee';
  const orgId = user.organizationId ? String(user.organizationId) : undefined;
  const deptId = user.departmentId ? String(user.departmentId) : undefined;

  if (role === 'admin' || role === 'visitor') {
    return { role, memberIds: [], teamIds: [], projectIds: [], taskFilter: null };
  }

  if (role === 'employee') {
    const empObjId = new mongoose.Types.ObjectId(userId);
    return {
      role,
      memberIds: [userId],
      teamIds: [],
      projectIds: [],
      taskFilter: { $or: [{ assignee: empObjId }, { 'stages.assignee': empObjId }] },
    };
  }

  if (role === 'manager') {
    const scope = await getManagerTeamScope(userId, orgId, deptId);
    const memberObjIds = scope.memberIds.map((id) => new mongoose.Types.ObjectId(id));
    const teamObjIds = scope.teamIds.map((id) => new mongoose.Types.ObjectId(id));
    const projectObjIds = scope.projectIds.map((id) => new mongoose.Types.ObjectId(id));
    const selfObjId = new mongoose.Types.ObjectId(userId);

    const unassignedTargets: any[] = [{ creator: selfObjId }];
    if (projectObjIds.length > 0) unassignedTargets.push({ project: { $in: projectObjIds } });
    if (teamObjIds.length > 0) unassignedTargets.push({ team: { $in: teamObjIds } });
    if (deptId && mongoose.Types.ObjectId.isValid(deptId)) {
      unassignedTargets.push({ department: new mongoose.Types.ObjectId(deptId) });
    }

    return {
      role,
      memberIds: scope.memberIds,
      teamIds: scope.teamIds,
      projectIds: scope.projectIds,
      taskFilter: {
        $or: [
          { assignee: { $in: memberObjIds } },
          {
            $and: [
              { $or: [{ assignee: null }, { assignee: { $exists: false } }] },
              { $or: unassignedTargets },
            ],
          },
        ],
      },
    };
  }

  // role === 'lead'
  const leadDoc = await User.findById(userId).select('managerId departmentId').lean();
  const leadManagerId = leadDoc?.managerId ? leadDoc.managerId.toString() : undefined;
  const effectiveDeptId = deptId || (leadDoc?.departmentId ? leadDoc.departmentId.toString() : undefined);

  const [leadScope, siblingLeadsCount, mgrScope] = await Promise.all([
    getLeadTeamScope(userId, orgId, effectiveDeptId),
    leadManagerId
      ? User.countDocuments({ managerId: leadManagerId, role: 'lead', isActive: true })
      : Promise.resolve(0),
    leadManagerId
      ? getManagerTeamScope(leadManagerId, orgId, effectiveDeptId)
      : Promise.resolve({ memberIds: [] as string[], teamIds: [] as string[], projectIds: [] as string[] }),
  ]);

  // When a Manager has 1 dedicated Team Lead (standard hierarchy), the Lead supervises that Manager's team;
  // otherwise scope strictly to the Team Lead's led teams + memberships.
  const memberIds =
    leadManagerId && siblingLeadsCount <= 1
      ? Array.from(new Set([userId, ...mgrScope.memberIds]))
      : leadScope.memberUserIds;
  const teamIds = Array.from(new Set([...leadScope.teamIds, ...mgrScope.teamIds]));

  const teamObjIds = teamIds.map((id) => new mongoose.Types.ObjectId(id));
  const leadProjects = await Project.find({
    ...(orgId ? { organizationId: orgId } : {}),
    $or: [
      ...(teamObjIds.length > 0 ? [{ teamId: { $in: teamObjIds } }] : []),
      ...(leadManagerId ? [{ managerId: leadManagerId }] : []),
    ],
  })
    .select('_id')
    .lean();
  const projectIds = Array.from(
    new Set([...mgrScope.projectIds, ...leadProjects.map((p: any) => p._id.toString())])
  );

  const memberObjIds = memberIds.map((id) => new mongoose.Types.ObjectId(id));
  const projectObjIds = projectIds.map((id) => new mongoose.Types.ObjectId(id));
  const selfObjId = new mongoose.Types.ObjectId(userId);

  const unassignedTargets: any[] = [{ creator: selfObjId }];
  if (teamObjIds.length > 0) unassignedTargets.push({ team: { $in: teamObjIds } });
  if (projectObjIds.length > 0) unassignedTargets.push({ project: { $in: projectObjIds } });
  if (effectiveDeptId && mongoose.Types.ObjectId.isValid(effectiveDeptId)) {
    unassignedTargets.push({ department: new mongoose.Types.ObjectId(effectiveDeptId) });
  }

  return {
    role,
    memberIds,
    teamIds,
    projectIds,
    taskFilter: {
      $or: [
        { assignee: { $in: memberObjIds } },
        {
          $and: [
            { $or: [{ assignee: null }, { assignee: { $exists: false } }] },
            { $or: unassignedTargets },
          ],
        },
      ],
    },
  };
}
