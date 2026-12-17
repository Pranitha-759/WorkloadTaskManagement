'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronRight,
  GitBranch,
  Search,
  Users,
  ShieldCheck,
  Briefcase,
  Mail,
  MapPin,
  Clock,
  CheckCircle2,
  ListChecks,
} from 'lucide-react';
import { api } from '../../services/api';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Badge } from '../ui/badge';
import { UserAvatar } from '../ui/UserAvatar';

interface TaskPreview {
  _id: string;
  key: string;
  title: string;
  status: string;
  priority: string;
}

interface TreeMember {
  _id: string;
  fullName: string;
  email: string;
  role: string;
  title: string;
  avatar?: string;
  departmentName: string;
  branchName: string;
  workingHoursPerDay: number;
  teamNames: string[];
  activeTasksCount: number;
  completedTasksCount: number;
  activeTasks: TaskPreview[];
}

interface ManagerTreeNode extends TreeMember {
  specializationLabel: string;
  assignedLeadsCount: number;
  assignedEmployeesCount: number;
  totalUnderManager: number;
  teamActiveTasksCount: number;
  teams: { _id: string; name: string; leadName?: string }[];
  leads: TreeMember[];
  members: TreeMember[];
}

interface TeamTreePayload {
  projectTitle: string;
  overallManager: TreeMember | null;
  summary: {
    totalManagers: number;
    totalLeads: number;
    totalEmployees: number;
    totalStaff: number;
    totalTeams: number;
  };
  managers: ManagerTreeNode[];
}

export const TeamHierarchyTree: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const [treeData, setTreeData] = useState<TeamTreePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [rootExpanded, setRootExpanded] = useState(true);
  const [expandedManagers, setExpandedManagers] = useState<Record<string, boolean>>({});
  const [expandedMembers, setExpandedMembers] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');

  useEffect(() => {
    const loadTree = (force = false) => {
      api
        .get('/team-tree', force ? { ttlMs: 0 } : { ttlMs: 15000 })
        .then((res: any) => {
          if (res.success && res.data) {
            setTreeData(res.data);
            if (res.data.managers?.length > 0) {
              setExpandedManagers((prev) =>
                Object.keys(prev).length > 0 ? prev : { [res.data.managers[0]._id]: true }
              );
            }
          }
        })
        .catch((err) => console.error('Failed to load team tree', err))
        .finally(() => setLoading(false));
    };

    loadTree(false);
    const onRefresh = () => loadTree(true);
    window.addEventListener('worksphere:refresh', onRefresh);
    return () => window.removeEventListener('worksphere:refresh', onRefresh);
  }, []);

  const filteredManagers = useMemo(() => {
    const managers = treeData?.managers || [];
    const q = search.trim().toLowerCase();
    if (!q) return managers;

    return managers
      .map((mgr) => {
        const mgrMatch =
          mgr.fullName.toLowerCase().includes(q) ||
          mgr.title.toLowerCase().includes(q) ||
          mgr.departmentName.toLowerCase().includes(q) ||
          mgr.specializationLabel.toLowerCase().includes(q);
        if (mgrMatch) return mgr;

        const matchingLeads = mgr.leads.filter(
          (l) =>
            l.fullName.toLowerCase().includes(q) ||
            l.title.toLowerCase().includes(q) ||
            l.teamNames.some((t) => t.toLowerCase().includes(q))
        );
        const matchingMembers = mgr.members.filter(
          (m) =>
            m.fullName.toLowerCase().includes(q) ||
            m.title.toLowerCase().includes(q) ||
            m.departmentName.toLowerCase().includes(q) ||
            m.teamNames.some((t) => t.toLowerCase().includes(q))
        );

        if (matchingLeads.length === 0 && matchingMembers.length === 0) return null;
        return {
          ...mgr,
          leads: matchingLeads,
          members: matchingMembers,
        };
      })
      .filter(Boolean) as ManagerTreeNode[];
  }, [treeData, search]);

  const toggleManager = (id: string) => {
    setExpandedManagers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleMember = (id: string) => {
    setExpandedMembers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAllManagers = () => {
    const next: Record<string, boolean> = {};
    (treeData?.managers || []).forEach((m) => {
      next[m._id] = true;
    });
    setRootExpanded(true);
    setExpandedManagers(next);
  };

  const collapseAllManagers = () => {
    setExpandedManagers({});
  };

  const renderMemberDetailNode = (member: TreeMember, isLeadNode = false) => {
    const isExpanded = !!expandedMembers[member._id];
    return (
      <div key={member._id} className="relative pl-5">
        {/* Horizontal tree connector */}
        <span className="absolute left-0 top-5 w-4 h-px bg-[#CBD5E1]" aria-hidden="true" />
        <div className="rounded-md border border-[#E2E8F0] bg-white hover:border-[#2563EB]/40 transition-colors">
          <button
            type="button"
            onClick={() => toggleMember(member._id)}
            className="w-full flex flex-wrap items-center justify-between gap-2 p-2.5 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <UserAvatar src={member.avatar} name={member.fullName} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold text-[#172033] truncate">{member.fullName}</span>
                  {isLeadNode && (
                    <Badge variant="accent" className="text-[10px] py-0 px-1.5">
                      Team Lead
                    </Badge>
                  )}
                </div>
                <p className="text-[11px] text-[#64748B] truncate">
                  {member.title} &bull; {member.branchName}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Badge variant={member.activeTasksCount > 0 ? 'warning' : 'outline'} className="text-[10px] tabular-nums">
                {member.activeTasksCount} active
              </Badge>
              <Badge variant="success" className="text-[10px] tabular-nums">
                {member.completedTasksCount} done
              </Badge>
              {isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
              )}
            </div>
          </button>

          {isExpanded && (
            <div className="px-3 pb-3 pt-2 border-t border-[#E2E8F0] bg-[#F8FAFC] text-[11px] space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[#475569]">
                <div className="flex items-center gap-1.5 truncate">
                  <Mail className="h-3 w-3 text-[#64748B] shrink-0" />
                  <span className="truncate">{member.email}</span>
                </div>
                <div className="flex items-center gap-1.5 truncate">
                  <Briefcase className="h-3 w-3 text-[#64748B] shrink-0" />
                  <span className="truncate">{member.departmentName}</span>
                </div>
                <div className="flex items-center gap-1.5 truncate">
                  <MapPin className="h-3 w-3 text-[#64748B] shrink-0" />
                  <span className="truncate">{member.branchName}</span>
                </div>
                <div className="flex items-center gap-1.5 truncate">
                  <Clock className="h-3 w-3 text-[#64748B] shrink-0" />
                  <span>{member.workingHoursPerDay}h / day capacity</span>
                </div>
              </div>

              {member.teamNames.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[#64748B] font-medium">Assigned Teams:</span>
                  {member.teamNames.map((tn) => (
                    <Badge key={tn} variant="outline" className="text-[10px] bg-white">
                      {tn}
                    </Badge>
                  ))}
                </div>
              )}

              <div className="space-y-1">
                <div className="flex items-center gap-1 font-semibold text-[#172033]">
                  <ListChecks className="h-3 w-3 text-[#2563EB]" />
                  <span>Active Assigned Tasks ({member.activeTasks.length})</span>
                </div>
                {member.activeTasks.length === 0 ? (
                  <p className="text-[#94A3B8]">No active tasks assigned currently.</p>
                ) : (
                  <div className="space-y-1">
                    {member.activeTasks.map((tk) => (
                      <Link
                        key={tk._id}
                        href={`/dashboard/tasks/${tk._id}`}
                        className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-white border border-[#E2E8F0] hover:border-[#2563EB] transition-colors"
                      >
                        <span className="truncate text-[#172033]">
                          <span className="font-mono font-semibold text-[#2563EB] mr-1.5">{tk.key}</span>
                          {tk.title}
                        </span>
                        <Badge variant="outline" className="text-[10px] capitalize shrink-0">
                          {tk.status.replace('_', ' ')}
                        </Badge>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b border-[#E2E8F0] px-5 py-3.5 bg-[#F5F7FA]/60">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-md bg-[#17243A] text-white flex items-center justify-center shrink-0">
              <GitBranch className="h-3.5 w-3.5" />
            </div>
            <div>
              <CardTitle className="text-[15px] font-semibold text-[#172033]">
                Project Hierarchy &amp; Manager Teams Tree
              </CardTitle>
              <p className="text-xs text-[#64748B]">
                Overall Team Manager &rarr; All Managers &rarr; Click any Manager to inspect assigned teams &amp; members
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={expandAllManagers}
              className="px-2.5 py-1 rounded border border-[#E2E8F0] bg-white hover:bg-[#F5F7FA] text-[#172033] font-medium cursor-pointer"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={collapseAllManagers}
              className="px-2.5 py-1 rounded border border-[#E2E8F0] bg-white hover:bg-[#F5F7FA] text-[#64748B] font-medium cursor-pointer"
            >
              Collapse
            </button>
          </div>
        </div>

        <div className="mt-3 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by manager, team lead, employee name, role, or team..."
            className="w-full h-8 rounded-md border border-[#E2E8F0] bg-white pl-8 pr-3 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB]"
          />
        </div>
      </CardHeader>

      <CardContent className={`p-4 ${compact ? 'max-h-[640px] overflow-y-auto' : ''}`}>
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-md bg-[#F5F7FA] animate-pulse" />
            ))}
          </div>
        ) : !treeData?.overallManager ? (
          <p className="text-xs text-[#94A3B8]">Organization hierarchy unavailable.</p>
        ) : (
          <div className="space-y-3">
            {/* Level 1: Single Overall Team Manager */}
            <div className="rounded-lg border border-[#17243A]/20 bg-[#17243A] text-white">
              <button
                type="button"
                onClick={() => setRootExpanded((prev) => !prev)}
                className="w-full flex flex-wrap items-center justify-between gap-2 p-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    src={treeData.overallManager.avatar}
                    name={treeData.overallManager.fullName}
                    size="md"
                    className="border-white/30"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-white">
                        {treeData.overallManager.fullName}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded bg-[#2563EB] text-white">
                        <ShieldCheck className="h-3 w-3" />
                        Overall Team Manager
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 truncate">
                      {treeData.overallManager.title} &bull; {treeData.projectTitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-[11px] shrink-0">
                  <span className="px-2 py-0.5 rounded bg-white/10 text-slate-100 tabular-nums">
                    {treeData.summary.totalManagers} Managers
                  </span>
                  <span className="px-2 py-0.5 rounded bg-white/10 text-slate-100 tabular-nums">
                    {treeData.summary.totalLeads + treeData.summary.totalEmployees} Assigned Staff
                  </span>
                  {rootExpanded ? (
                    <ChevronDown className="h-4 w-4 text-slate-200" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-200" />
                  )}
                </div>
              </button>
            </div>

            {/* Level 2: All Managers Under Overall Manager */}
            {rootExpanded && (
              <div className="ml-4 pl-4 border-l-2 border-[#CBD5E1] space-y-3">
                {filteredManagers.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] py-2">No managers or team members match "{search}".</p>
                ) : (
                  filteredManagers.map((mgr) => {
                    const isMgrExpanded = !!expandedManagers[mgr._id] || Boolean(search.trim());
                    return (
                      <div key={mgr._id} className="relative">
                        {/* Branch connector line to manager node */}
                        <span
                          className="absolute -left-4 top-6 w-4 h-0.5 bg-[#CBD5E1]"
                          aria-hidden="true"
                        />

                        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden">
                          <button
                            type="button"
                            onClick={() => toggleManager(mgr._id)}
                            className="w-full flex flex-wrap items-center justify-between gap-2 p-3 text-left hover:bg-[#EFF6FF]/60 transition-colors cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <UserAvatar src={mgr.avatar} name={mgr.fullName} size="md" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[13px] font-semibold text-[#172033]">
                                    {mgr.fullName}
                                  </span>
                                  <Badge variant="default" className="text-[10px]">
                                    Manager
                                  </Badge>
                                </div>
                                <p className="text-[11px] text-[#64748B] truncate">
                                  {mgr.title} &bull; {mgr.specializationLabel}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <Badge variant="outline" className="bg-white text-[10px] tabular-nums">
                                <Users className="h-3 w-3 mr-1 text-[#2563EB]" />
                                {mgr.totalUnderManager} assigned
                              </Badge>
                              <Badge variant="warning" className="text-[10px] tabular-nums">
                                {mgr.teamActiveTasksCount} active tasks
                              </Badge>
                              {isMgrExpanded ? (
                                <ChevronDown className="h-4 w-4 text-[#2563EB]" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-[#64748B]" />
                              )}
                            </div>
                          </button>

                          {/* Level 3: Team Leads & Assigned Employees Tree under clicked Manager */}
                          {isMgrExpanded && (
                            <div className="px-4 pb-4 pt-3 border-t border-[#E2E8F0] bg-[#F5F7FA]/50 space-y-3">
                              {/* Manager Summary & Teams */}
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] bg-white border border-[#E2E8F0] rounded-md px-3 py-2">
                                <span className="truncate">
                                  <strong className="text-[#172033]">Email:</strong> {mgr.email} &bull;{' '}
                                  <strong className="text-[#172033]">Branch:</strong> {mgr.branchName}
                                </span>
                                {mgr.teams.length > 0 && (
                                  <div className="flex items-center gap-1 flex-wrap">
                                    {mgr.teams.map((tm) => (
                                      <Badge key={tm._id} variant="outline" className="text-[10px] bg-[#F8FAFC]">
                                        {tm.name}
                                      </Badge>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* Nested Tree Nodes: Leads + Assigned Employees */}
                              <div className="ml-2.5 pl-1 border-l-2 border-[#CBD5E1] space-y-2">
                                {mgr.leads.map((lead) => renderMemberDetailNode(lead, true))}
                                {mgr.members.length === 0 && mgr.leads.length === 0 ? (
                                  <p className="pl-5 text-xs text-[#94A3B8] py-1">
                                    No direct team members assigned under this manager yet.
                                  </p>
                                ) : (
                                  mgr.members.map((emp) => renderMemberDetailNode(emp, false))
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
