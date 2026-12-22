'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Users,
  CheckSquare,
  AlertOctagon,
  Clock,
  Sparkles,
  ArrowRight,
  Activity,
  Layers,
  Briefcase,
  UserCheck,
} from 'lucide-react';
import { api } from '../../../services/api';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { AnimatedNumber } from '../../../components/ui/AnimatedNumber';
import { UserAvatar } from '../../../components/ui/UserAvatar';
import { CompanyNewsCard } from '../../../components/announcements/CompanyNewsCard';
import { TeamHierarchyTree } from '../../../components/organization/TeamHierarchyTree';

export default function LeadDashboardPage() {
  const [stats, setStats] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [teamTab, setTeamTab] = useState<'tree' | 'direct'>('tree');
  const [taskScope, setTaskScope] = useState<'mine' | 'team' | 'all'>('team');
  const [isSwitchingScope, setIsSwitchingScope] = useState(false);

  const loadLeadDashboard = (forceFresh = false, scopeOverride: 'mine' | 'team' | 'all' = taskScope) => {
    api
      .get(`/dashboard/stats?scope=${scopeOverride}`, forceFresh ? { noCache: true } : { swr: true })
      .then((res: any) => {
        if (res.success) setStats(res.data);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        setIsLoading(false);
        setIsSwitchingScope(false);
      });
  };

  useEffect(() => {
    loadLeadDashboard(false, taskScope);
    const onRefresh = () => loadLeadDashboard(true, taskScope);
    window.addEventListener('worksphere:refresh', onRefresh);
    return () => window.removeEventListener('worksphere:refresh', onRefresh);
  }, [taskScope]);

  const handleTaskScopeChange = (nextScope: 'mine' | 'team' | 'all') => {
    if (nextScope === taskScope) return;
    setIsSwitchingScope(true);
    setTaskScope(nextScope);
  };

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
      </div>
    );
  }

  const overview = stats?.overview || {};
  const activeTasks = stats?.activeTasks || [];
  const blockedTasks = stats?.blockedTasks || [];
  const teamMembers = stats?.teamMembers || [];
  const scopedProjects = stats?.projects || [];
  const supervisedTeamNames: string[] = stats?.supervisedTeamNames || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">Team Lead Dashboard</h1>
          <p
            className="text-[13px] text-[#64748B] mt-0.5 truncate"
            title={
              supervisedTeamNames.length > 0
                ? `Supervising ${supervisedTeamNames.join(', ')} • Sprint execution, blockers & stage tracking`
                : undefined
            }
          >
            {supervisedTeamNames.length > 0
              ? `Supervising ${supervisedTeamNames.join(', ')} • Sprint execution, blockers & stage tracking`
              : 'Sprint execution, blocker resolution, cross-role task tracking, and team progress'}
          </p>
        </div>
        <div className="flex flex-nowrap items-center gap-1.5 shrink-0 overflow-x-auto max-w-full pb-0.5 lg:pb-0">
          <Button
            type="button"
            size="sm"
            variant={taskScope === 'mine' ? 'default' : 'outline'}
            onClick={() => handleTaskScopeChange('mine')}
            className="gap-1.5 h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <UserCheck className="h-3.5 w-3.5 shrink-0" />
            <span>My Tasks</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={taskScope === 'team' ? 'default' : 'outline'}
            onClick={() => handleTaskScopeChange('team')}
            className="gap-1.5 h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>My Team Tasks</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={taskScope === 'all' ? 'default' : 'outline'}
            onClick={() => handleTaskScopeChange('all')}
            className="gap-1.5 h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span>All Tasks</span>
          </Button>
          <Button
            href="/dashboard/workload"
            size="sm"
            variant="teal"
            className="gap-1.5 h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <Activity className="h-3.5 w-3.5 shrink-0" />
            <span>Team Capacity</span>
          </Button>
          <Button
            href={`/dashboard/tasks?scope=${taskScope}`}
            size="sm"
            variant="sky"
            className="gap-1.5 h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <CheckSquare className="h-3.5 w-3.5 shrink-0" />
            <span>Task Board</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-1">
          <span className="text-slate-500 text-xs font-medium block">Team Members</span>
          <AnimatedNumber value={overview.membersCount || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-2">
          <span className="text-slate-500 text-xs font-medium block">Active Tasks</span>
          <AnimatedNumber value={overview.activeTasksCount || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-3">
          <span className="text-slate-500 text-xs font-medium block">Blocked Tasks</span>
          <AnimatedNumber value={overview.blockedTasksCount || 0} className="text-xl font-semibold text-red-600 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-4">
          <span className="text-slate-500 text-xs font-medium block">Overdue Tasks</span>
          <AnimatedNumber value={overview.overdueTasksCount || 0} className="text-xl font-semibold text-amber-700 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-5">
          <span className="text-slate-500 text-xs font-medium block">Pending Timesheets</span>
          <Link href="/dashboard/timesheets" className="text-xl font-semibold text-slate-900 mt-1 block hover:underline">
            <AnimatedNumber value={overview.pendingTimesheetsCount || 0} />
          </Link>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Active Tasks In Progress with Progress & Assigner */}
        <Card>
          <CardHeader className="border-b border-[#E2E8F0] px-5 py-3.5 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-[15px] font-semibold text-[#172033]">
                    {taskScope === 'mine'
                      ? 'My Assigned Tasks'
                      : taskScope === 'team'
                      ? 'My Team Projects & Sprint Tasks'
                      : 'All Portal Tasks & Projects'}
                  </CardTitle>
                  {isSwitchingScope && (
                    <span className="text-[11px] font-medium text-[#2563EB]">Updating...</span>
                  )}
                </div>
                <p className="text-xs text-[#64748B]">
                  {taskScope === 'mine'
                    ? 'Showing only tasks and stages personally assigned to you'
                    : taskScope === 'team'
                    ? 'Showing only projects and tasks assigned to your team'
                    : 'Showing all tasks across the portal'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <div className="flex items-center gap-1 bg-[#F5F7FA] p-1 rounded-md border border-[#E2E8F0] text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => handleTaskScopeChange('mine')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                      taskScope === 'mine'
                        ? 'bg-[#1E3A8A] text-white shadow-xs font-semibold'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    My Tasks
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTaskScopeChange('team')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                      taskScope === 'team'
                        ? 'bg-[#1E3A8A] text-white shadow-xs font-semibold'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    My Team Tasks
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTaskScopeChange('all')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                      taskScope === 'all'
                        ? 'bg-[#1E3A8A] text-white shadow-xs font-semibold'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    All Tasks
                  </button>
                </div>
                <Link
                  href={`/dashboard/tasks?scope=${taskScope}`}
                  className="text-xs text-[#2563EB] hover:underline font-medium flex items-center gap-1 shrink-0"
                >
                  Task Board <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </div>
            {scopedProjects.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#64748B] mr-1">
                  {taskScope === 'team' ? 'Team Projects:' : 'Portal Projects:'}
                </span>
                {scopedProjects.map((proj: any) => (
                  <Link
                    key={proj._id}
                    href={`/dashboard/tasks?scope=${taskScope}`}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100 transition-colors"
                  >
                    <Briefcase className="h-3 w-3" />
                    <span>{proj.title || proj.key}</span>
                  </Link>
                ))}
              </div>
            )}
          </CardHeader>
          <CardContent className="p-4 space-y-3">
            {activeTasks.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">No tasks currently active.</p>
            ) : (
              activeTasks.slice(0, 8).map((t: any) => {
                const progress = t.progress ?? (t.status === 'completed' ? 100 : t.status === 'under_review' ? 80 : 25);
                return (
                  <div key={t._id} className="pb-3 border-b border-[#E2E8F0] last:border-0 last:pb-0 space-y-2">
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <Link href={`/dashboard/tasks/${t._id}`} className="group min-w-0">
                        <span className="font-mono font-semibold text-[#2563EB]">{t.key}</span>
                        <span className="font-medium text-[#172033] group-hover:text-[#2563EB] ml-2">{t.title}</span>
                        {t.description && (
                          <p className="text-[11px] font-normal text-[#64748B] line-clamp-1 mt-0.5" title={t.description}>
                            {t.description}
                          </p>
                        )}
                      </Link>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge variant="secondary" className="capitalize text-[10px]">
                          {t.status?.replace('_', ' ')}
                        </Badge>
                        <Badge variant={t.priority === 'critical' ? 'danger' : 'outline'} className="text-[10px] capitalize">
                          {t.priority}
                        </Badge>
                      </div>
                    </div>

                    {/* Progress Bar & Assigner Info */}
                    <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                      <div className="flex items-center gap-1.5">
                        {t.assignee && (
                          <span className="font-medium text-[#172033]">
                            {t.assignee.firstName} {t.assignee.lastName}
                          </span>
                        )}
                        <span className="text-[#94A3B8]">
                          &bull; By {t.creator?.firstName ? `${t.creator.firstName} ${t.creator.lastName || ''}` : 'Admin'}
                        </span>
                      </div>
                      <span className="font-medium text-[#172033] tabular-nums">{progress}%</span>
                    </div>

                    <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          progress === 100 ? 'bg-[#16A34A]' : progress >= 60 ? 'bg-[#2563EB]' : 'bg-[#D97706]'
                        }`}
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Project Team Tree & Direct Team + Blocked Tasks */}
        <div className="space-y-6">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-md border border-[#E2E8F0] bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setTeamTab('tree')}
                  className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                    teamTab === 'tree' ? 'bg-[#17243A] text-white' : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  All Managers &amp; Team Tree
                </button>
                <button
                  type="button"
                  onClick={() => setTeamTab('direct')}
                  className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                    teamTab === 'direct' ? 'bg-[#17243A] text-white' : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  My Direct Team ({teamMembers.length})
                </button>
              </div>
              <Link href="/dashboard/workload" className="text-xs text-[#2563EB] hover:underline font-medium">
                Capacity Heatmap &rarr;
              </Link>
            </div>

            {teamTab === 'tree' ? (
              <TeamHierarchyTree compact />
            ) : (
              <Card>
                <CardHeader className="flex flex-row items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-[#2563EB]" />
                    <CardTitle className="text-[15px] font-semibold text-[#172033]">
                      My Direct Team ({teamMembers.length})
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="p-4">
                  {teamMembers.length === 0 ? (
                    <p className="text-xs text-[#94A3B8]">No team members assigned yet.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {teamMembers.map((member: any) => {
                        const fullName = `${member?.firstName || ''} ${member?.lastName || ''}`.trim();
                        return (
                          <div
                            key={member._id}
                            className="flex items-center gap-2.5 p-2.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                          >
                            <UserAvatar src={member?.avatar} name={fullName} size="md" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-[#172033] truncate">{fullName}</p>
                              <p className="text-[11px] text-[#64748B] truncate">{member?.title || member?.role}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>

          <Card className={blockedTasks.length > 0 ? 'border-red-200' : ''}>
            <CardHeader className="border-b border-[#E2E8F0] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <AlertOctagon className={`h-4 w-4 ${blockedTasks.length > 0 ? 'text-[#DC2626]' : 'text-[#64748B]'}`} />
                <CardTitle className="text-[15px] font-semibold text-[#172033]">Blocked Tasks Requiring Resolution</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-3">
              {blockedTasks.length === 0 ? (
                <p className="text-xs text-[#16A34A] font-medium">All team tasks are currently unblocked and progressing normally.</p>
              ) : (
                blockedTasks.map((t: any) => (
                  <Link
                    key={t._id}
                    href={`/dashboard/tasks/${t._id}`}
                    className="block p-3 bg-white border border-red-200 rounded-md hover:border-red-300 text-xs space-y-1 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[#DC2626]">{t.key}</span>
                      <Badge variant="danger">Blocked</Badge>
                    </div>
                    <p className="font-medium text-[#172033]">{t.title}</p>
                    {t.assignee && (
                      <span className="text-[11px] text-[#64748B] block">
                        Assignee: {t.assignee.firstName} {t.assignee.lastName}
                      </span>
                    )}
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <CompanyNewsCard limit={5} compact />
    </div>
  );
}
