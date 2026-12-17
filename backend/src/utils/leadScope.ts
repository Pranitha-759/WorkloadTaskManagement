import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { User } from '../models/User.js';

export interface LeadTeamScope {
  teamIds: string[];
  memberUserIds: string[];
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
