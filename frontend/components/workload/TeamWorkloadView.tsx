'use client';

import React, { useState, useEffect } from 'react';
import {
  Users,
  Briefcase,
  Clock,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Search,
  Filter,
  Layers,
  ArrowRight,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import { api } from '../../services/api';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { UserAvatar } from '../ui/UserAvatar';
import { MemberWorkloadModal } from './MemberWorkloadModal';

export const TeamWorkloadView: React.FC = () => {
  const [teams, setTeams] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [selectedMember, setSelectedMember] = useState<any | null>(null);

  const fetchTeamsWorkload = async () => {
    try {
      setIsLoading(true);
      const res: any = await api.get('/workload/teams/summary');
      if (res.success && res.data) {
        setTeams(res.data);
      }
    } catch (err) {
      console.error('Failed to load team workload summary', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTeamsWorkload();
  }, []);

  const getWorkloadBadge = (level: string) => {
    switch (level) {
      case 'overloaded':
        return <Badge variant="danger">Overloaded (&gt;100%)</Badge>;
      case 'near_capacity':
        return <Badge variant="warning">Near Capacity (90-100%)</Badge>;
      case 'balanced':
        return <Badge variant="secondary">Balanced (70-89%)</Badge>;
      case 'underutilized':
        return <Badge variant="success">Underutilized (&lt;70%)</Badge>;
      default:
        return <Badge variant="outline">{level}</Badge>;
    }
  };

  const filteredTeams = teams.filter((t) => {
    const matchesSearch =
      t.teamName.toLowerCase().includes(search.toLowerCase()) ||
      t.departmentName.toLowerCase().includes(search.toLowerCase()) ||
      t.lead?.fullName?.toLowerCase().includes(search.toLowerCase());
    const matchesDept = !deptFilter || t.departmentName === deptFilter;
    return matchesSearch && matchesDept;
  });

  const uniqueDepartments = Array.from(new Set(teams.map((t) => t.departmentName))).filter(Boolean);

  // Aggregate stats across all teams
  const totalAssigned = teams.reduce((sum, t) => sum + (t.metrics?.assignedTasksCount || 0), 0);
  const totalActive = teams.reduce((sum, t) => sum + (t.metrics?.activeTasksCount || 0), 0);
  const totalCompleted = teams.reduce((sum, t) => sum + (t.metrics?.completedTasksCount || 0), 0);
  const totalOverdue = teams.reduce((sum, t) => sum + (t.metrics?.overdueTasksCount || 0), 0);
  const overloadedTeamsCount = teams.filter((t) => t.metrics?.workloadLevel === 'overloaded').length;

  if (isLoading) {
    return (
      <div className="flex h-72 items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
          <p className="text-xs text-slate-500">Aggregating cross-team capacity and workload metrics...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Active Teams</p>
          <p className="text-[22px] font-semibold tabular-nums text-[#172033] mt-1">{teams.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Total Tasks Assigned</p>
          <p className="text-[22px] font-semibold tabular-nums text-[#2563EB] mt-1">{totalAssigned}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">In-Flight Active Tasks</p>
          <p className="text-[22px] font-semibold tabular-nums text-[#172033] mt-1">{totalActive}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Overdue Tasks</p>
          <p className={`text-[22px] font-semibold tabular-nums mt-1 ${totalOverdue > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
            {totalOverdue}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Teams Overloaded</p>
          <p className={`text-[22px] font-semibold tabular-nums mt-1 ${overloadedTeamsCount > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
            {overloadedTeamsCount}
          </p>
        </Card>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 bg-white rounded-lg border border-[#E2E8F0]">
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
            <input
              type="text"
              placeholder="Search team name, department, lead..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-9 rounded-md border border-[#E2E8F0] pl-8 pr-3 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
            />
          </div>

          {uniqueDepartments.length > 0 && (
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="h-9 rounded-md border border-[#E2E8F0] px-3 text-xs text-[#172033] bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
            >
              <option value="">All Departments</option>
              {uniqueDepartments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          )}
        </div>

        <Button size="sm" variant="outline" onClick={fetchTeamsWorkload} className="text-xs shrink-0">
          Refresh Teams
        </Button>
      </div>

      {/* Teams Workload Table */}
      <div className="space-y-3">
        {filteredTeams.map((team) => {
          const isExpanded = expandedTeamId === team.teamId;
          const { metrics, members } = team;

          return (
            <Card key={team.teamId} className="border-slate-200 shadow-xs overflow-hidden transition-all">
              {/* Summary Bar */}
              <div
                onClick={() => setExpandedTeamId(isExpanded ? null : team.teamId)}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex items-start sm:items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center font-bold text-secondary text-sm">
                    {team.teamName.substring(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-slate-900 text-sm">{team.teamName}</h3>
                      {getWorkloadBadge(metrics.workloadLevel)}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {team.departmentName} {team.centreName ? `• ${team.centreName}` : ''} • Lead:{' '}
                      <span className="font-semibold text-slate-700">{team.lead?.fullName || 'Unassigned'}</span>
                    </p>
                  </div>
                </div>

                {/* Team Task Metrics Counts */}
                <div className="grid grid-cols-4 sm:flex items-center gap-4 sm:gap-6 text-xs text-slate-600">
                  <div className="text-center sm:text-right">
                    <p className="text-[10px] uppercase font-bold text-slate-400">Members</p>
                    <p className="font-bold text-slate-900 text-sm mt-0.5">{metrics.memberCount}</p>
                  </div>
                  <div className="text-center sm:text-right">
                    <p className="text-[10px] uppercase font-bold text-slate-400">Active Tasks</p>
                    <p className="font-bold text-blue-600 text-sm mt-0.5">{metrics.activeTasksCount}</p>
                  </div>
                  <div className="text-center sm:text-right">
                    <p className="text-[10px] uppercase font-bold text-slate-400">Completed</p>
                    <p className="font-bold text-emerald-600 text-sm mt-0.5">{metrics.completedTasksCount}</p>
                  </div>
                  <div className="text-center sm:text-right">
                    <p className="text-[10px] uppercase font-bold text-slate-400">Overdue</p>
                    <p
                      className={`text-sm mt-0.5 font-bold ${
                        metrics.overdueTasksCount > 0 ? 'text-red-600' : 'text-slate-400'
                      }`}
                    >
                      {metrics.overdueTasksCount}
                    </p>
                  </div>

                  <div className="hidden md:block text-right min-w-[100px]">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 mb-1">
                      <span>Avg Util</span>
                      <span className="font-extrabold text-slate-900">{metrics.averageUtilization}%</span>
                    </div>
                    <div className="w-24 bg-slate-200 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          metrics.averageUtilization > 100
                            ? 'bg-red-500'
                            : metrics.averageUtilization >= 90
                            ? 'bg-amber-500'
                            : metrics.averageUtilization >= 70
                            ? 'bg-secondary'
                            : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, metrics.averageUtilization)}%` }}
                      />
                    </div>
                  </div>

                  <button className="p-1 rounded-md text-slate-400 hover:text-slate-700">
                    {isExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              {/* Expanded Member Drilldown */}
              {isExpanded && (
                <div className="border-t border-slate-100 bg-slate-50/50 p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                      Team Members Capacity &amp; Task Commitments
                    </h4>
                    <span className="text-[11px] text-slate-500">
                      Click any member to view active stage, location &amp; time occupied
                    </span>
                  </div>

                  {members && members.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500 font-semibold">
                            <th className="pb-2">Member</th>
                            <th className="pb-2">Role In Team</th>
                            <th className="pb-2">Allocation</th>
                            <th className="pb-2 text-center">Assigned</th>
                            <th className="pb-2 text-center">Active</th>
                            <th className="pb-2 text-center">Completed</th>
                            <th className="pb-2 text-center">Overdue</th>
                            <th className="pb-2 text-right">Est / Act Hours</th>
                            <th className="pb-2 text-right">Weekly Utilization</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {members.map((m: any) => (
                            <tr
                              key={m._id}
                              onClick={() => setSelectedMember(m)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedMember(m);
                                }
                              }}
                              title={`Click to view ${m.fullName}'s location, active task stages, utilization & occupied hours`}
                              className="group cursor-pointer hover:bg-blue-50/60 transition-colors"
                            >
                              <td className="py-2.5 font-bold text-slate-900">
                                <div className="flex items-center gap-2.5">
                                  <UserAvatar src={m.avatar} name={m.fullName} size="xs" />
                                  <div>
                                    <div className="flex items-center gap-1 group-hover:text-blue-700 transition-colors">
                                      <span>{m.fullName}</span>
                                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-blue-600 transition-colors" />
                                    </div>
                                    <span className="text-[10px] text-slate-400 font-normal">{m.title}</span>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2.5 capitalize font-medium text-slate-700">{m.roleInTeam}</td>
                              <td className="py-2.5 font-bold text-slate-800">{m.allocationPercentage}%</td>
                              <td className="py-2.5 text-center font-semibold text-slate-800">{m.assignedTasksCount}</td>
                              <td className="py-2.5 text-center font-bold text-blue-600">{m.activeTasksCount}</td>
                              <td className="py-2.5 text-center font-bold text-emerald-600">{m.completedTasksCount}</td>
                              <td className="py-2.5 text-center">
                                <span
                                  className={`font-bold ${
                                    m.overdueTasksCount > 0 ? 'text-red-600' : 'text-slate-400'
                                  }`}
                                >
                                  {m.overdueTasksCount}
                                </span>
                              </td>
                              <td className="py-2.5 text-right text-slate-600">
                                {m.estimatedHours}h / {m.actualLoggedHours}h
                              </td>
                              <td className="py-2.5 text-right">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-full font-bold text-[11px] ${
                                    m.utilizationPercentage > 100
                                      ? 'bg-red-100 text-red-800'
                                      : m.utilizationPercentage >= 90
                                      ? 'bg-amber-100 text-amber-900'
                                      : m.utilizationPercentage >= 70
                                      ? 'bg-blue-100 text-blue-800'
                                      : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {m.utilizationPercentage}%
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400 italic">No members assigned to this team yet.</p>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>

      <MemberWorkloadModal
        employeeId={selectedMember?._id || null}
        preview={selectedMember}
        onClose={() => setSelectedMember(null)}
      />
    </div>
  );
};
