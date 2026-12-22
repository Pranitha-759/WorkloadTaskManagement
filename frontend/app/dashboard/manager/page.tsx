'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Users,
  Briefcase,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Activity,
  Sliders,
  Calendar,
  ChevronRight,
  TrendingUp,
  MapPin,
  Building2,
  Layers,
  ArrowRight,
  CheckSquare,
} from 'lucide-react';
import { api } from '../../../services/api';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { AnimatedNumber } from '../../../components/ui/AnimatedNumber';
import { CompanyNewsCard } from '../../../components/announcements/CompanyNewsCard';
import { TeamHierarchyTree } from '../../../components/organization/TeamHierarchyTree';

export default function ManagerDashboardPage() {
  const [stats, setStats] = useState<any>(null);
  const [centres, setCentres] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [taskScope, setTaskScope] = useState<'team' | 'all'>('team');
  const [isSwitchingScope, setIsSwitchingScope] = useState(false);
  const [taskViewTab, setTaskViewTab] = useState<'deadlines' | 'all'>('deadlines');

  const loadDashboard = (forceFresh = false, scopeOverride: 'team' | 'all' = taskScope) => {
    const opts = forceFresh ? { noCache: true } : { swr: true, ttlMs: 60000 };
    api
      .get(`/dashboard/stats?scope=${scopeOverride}`, opts)
      .then((res: any) => {
        if (res.success) setStats(res.data);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        setIsLoading(false);
        setIsSwitchingScope(false);
      });

    api
      .get('/centres/summary', { ttlMs: 120000, swr: true })
      .then((res: any) => {
        if (res.success) setCentres(res.data || []);
      })
      .catch(() => null);
  };

  useEffect(() => {
    loadDashboard(false, taskScope);
    const onRefresh = () => loadDashboard(true, taskScope);
    window.addEventListener('worksphere:refresh', onRefresh);
    return () => window.removeEventListener('worksphere:refresh', onRefresh);
  }, [taskScope]);

  const handleTaskScopeChange = (nextScope: 'team' | 'all') => {
    if (nextScope === taskScope) return;
    setIsSwitchingScope(true);
    setTaskScope(nextScope);
    setTaskViewTab(nextScope === 'all' ? 'all' : 'deadlines');
  };

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
      </div>
    );
  }

  const overview = stats?.overview || {};
  const scopedProjects = stats?.projects || [];
  const deadlines = stats?.upcomingDeadlines || [];
  const recentTasks = stats?.recentTasks || [];
  const displayTasks = taskViewTab === 'deadlines' ? deadlines : recentTasks;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">Manager Dashboard</h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Department execution, task progress, capacity headroom, and regional branches
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={taskScope === 'team' ? 'default' : 'outline'}
            onClick={() => handleTaskScopeChange('team')}
            className="gap-1.5 whitespace-nowrap"
          >
            <Users className="h-3.5 w-3.5" />
            <span>My Team Tasks</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={taskScope === 'all' ? 'default' : 'outline'}
            onClick={() => handleTaskScopeChange('all')}
            className="gap-1.5 whitespace-nowrap"
          >
            <Layers className="h-3.5 w-3.5" />
            <span>All Tasks</span>
          </Button>
          <Button href="/dashboard/organization" size="sm" variant="sky" className="gap-1.5 whitespace-nowrap">
            <MapPin className="h-3.5 w-3.5" />
            <span>Branch Locations</span>
          </Button>
          <Button href="/dashboard/workload" size="sm" variant="success" className="gap-1.5 whitespace-nowrap">
            <Activity className="h-3.5 w-3.5" />
            <span>Workload Heatmap</span>
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-1">
          <span className="text-slate-500 text-xs font-medium block">Team Members</span>
          <AnimatedNumber value={overview.teamMembersCount || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-2">
          <span className="text-slate-500 text-xs font-medium block">Active Projects</span>
          <AnimatedNumber value={overview.activeProjectsCount || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-3">
          <span className="text-slate-500 text-xs font-medium block">Avg Utilization</span>
          <AnimatedNumber value={overview.avgUtilization || 0} suffix="%" className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-4">
          <span className="text-slate-500 text-xs font-medium block">Overloaded</span>
          <AnimatedNumber value={overview.overloadedEmployeesCount || 0} className="text-xl font-semibold text-red-600 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-5">
          <span className="text-slate-500 text-xs font-medium block">Pending Timesheets</span>
          <Link href="/dashboard/timesheets" className="text-xl font-semibold text-slate-900 mt-1 block hover:underline">
            <AnimatedNumber value={overview.pendingTimesheetsCount || 0} />
          </Link>
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-6">
          <span className="text-slate-500 text-xs font-medium block">Pending Leaves</span>
          <Link href="/dashboard/leaves" className="text-xl font-semibold text-slate-900 mt-1 block hover:underline">
            <AnimatedNumber value={overview.pendingLeavesCount || 0} />
          </Link>
        </Card>
      </div>

      {/* Row 2: Cross-Role Task Visibility & Progress Tracking */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Sprint Tasks & Progress Table */}
        <Card className="lg:col-span-2 min-w-0 overflow-hidden">
          <CardHeader className="border-b border-[#E2E8F0] px-5 py-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-[15px] font-semibold text-[#172033]">
                    {taskScope === 'team' ? 'My Team Projects & Tasks' : 'All Portal Tasks & Projects'}
                  </CardTitle>
                  {isSwitchingScope && (
                    <span className="text-[11px] font-medium text-[#2563EB]">Updating...</span>
                  )}
                </div>
                <p className="text-xs text-[#64748B]">
                  {taskScope === 'team'
                    ? 'Showing only projects and tasks assigned to your reporting team'
                    : 'Showing all tasks across every project and team in the portal'}
                </p>
              </div>

              {/* Separate Scope Buttons + Deadline/All Sub-toggle */}
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <div className="flex items-center gap-1 bg-[#F5F7FA] p-1 rounded-md border border-[#E2E8F0] text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => handleTaskScopeChange('team')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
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
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      taskScope === 'all'
                        ? 'bg-[#1E3A8A] text-white shadow-xs font-semibold'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    All Tasks
                  </button>
                </div>

                <div className="flex items-center gap-1 bg-[#F5F7FA] p-1 rounded-md border border-[#E2E8F0] text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setTaskViewTab('deadlines')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      taskViewTab === 'deadlines'
                        ? 'bg-white text-[#172033] shadow-xs font-semibold'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    Deadlines ({deadlines.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskViewTab('all')}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      taskViewTab === 'all'
                        ? 'bg-white text-[#172033] shadow-xs font-semibold'
                        : 'text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    {taskScope === 'team' ? `Team List (${recentTasks.length})` : `All Portal (${recentTasks.length})`}
                  </button>
                </div>
              </div>
            </div>

            {scopedProjects.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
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
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="bg-[#F5F7FA] border-b border-[#E2E8F0] text-[#64748B] text-xs font-medium">
                  <th className="px-4 py-2.5">Task &amp; Project</th>
                  <th className="px-4 py-2.5">Assignee &amp; Creator</th>
                  <th className="px-4 py-2.5">Progress</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {displayTasks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-xs text-[#94A3B8]">
                      No active tasks found for this view.
                    </td>
                  </tr>
                ) : (
                  displayTasks.map((task: any) => {
                    const progress = task.progress ?? (task.status === 'completed' ? 100 : task.status === 'under_review' ? 80 : 25);
                    return (
                      <tr key={task._id} className="hover:bg-[#F5F7FA]/70 transition-colors">
                        <td className="px-4 py-3">
                          <Link href={`/dashboard/tasks/${task._id}`} className="group block">
                            <span className="font-mono text-xs font-semibold text-[#2563EB]">{task.key}</span>
                            <span className="font-medium text-[#172033] group-hover:text-[#2563EB] block mt-0.5">
                              {task.title}
                            </span>
                          </Link>
                          {task.description && (
                            <p className="text-[11px] text-[#64748B] line-clamp-1 mt-0.5 max-w-md" title={task.description}>
                              {task.description}
                            </p>
                          )}
                          {task.project && (
                            <span className="text-[11px] text-[#94A3B8] block mt-0.5">
                              {task.project.title || task.project.key}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {task.assignee ? (
                            <span className="font-medium text-[#172033] text-xs">
                              {task.assignee.firstName} {task.assignee.lastName}
                            </span>
                          ) : (
                            <Badge variant="warning">Unassigned</Badge>
                          )}
                          <span className="text-[11px] text-[#94A3B8] block mt-0.5">
                            By {task.creator?.firstName ? `${task.creator.firstName} ${task.creator.lastName || ''}` : 'Admin'}
                            {task.creator?.role ? ` (${task.creator.role})` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="w-28 space-y-1">
                            <div className="flex justify-between items-center text-[11px]">
                              <span className="font-medium text-[#172033] tabular-nums">{progress}%</span>
                              <span className="text-[#94A3B8] tabular-nums">{task.actualHours || 0}/{task.estimatedHours || 8}h</span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  progress === 100
                                    ? 'bg-[#16A34A]'
                                    : progress >= 60
                                    ? 'bg-[#2563EB]'
                                    : 'bg-[#D97706]'
                                }`}
                                style={{ width: `${progress}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge
                            variant={
                              task.status === 'completed'
                                ? 'success'
                                : task.status === 'in_progress'
                                ? 'accent'
                                : task.status === 'under_review'
                                ? 'warning'
                                : task.status === 'blocked'
                                ? 'danger'
                                : 'outline'
                            }
                            className="capitalize"
                          >
                            {task.status?.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right text-xs font-medium text-[#64748B] tabular-nums whitespace-nowrap">
                          {new Date(task.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </CardContent>
          <div className="px-4 py-3 border-t border-[#E2E8F0] bg-[#F5F7FA] flex justify-between items-center text-xs">
            <span className="text-[#64748B]">
              {taskScope === 'team'
                ? 'Showing only your reporting team projects & tasks'
                : 'Showing all organization portal tasks'}
            </span>
            <Link
              href={`/dashboard/tasks?scope=${taskScope}`}
              className="text-[#2563EB] font-medium hover:underline flex items-center gap-1"
            >
              Open Task Board <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>

        {/* Explainable Smart Assign & Branch Overview */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-md bg-[#F5F7FA] border border-[#E2E8F0] text-[#172033]">
                  <Sliders className="h-4 w-4" />
                </div>
                <CardTitle className="text-sm font-semibold text-[#172033]">Explainable Task Assignment</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-[#64748B]">
              <p>
                When dispatching work, WorkSphere scores candidates against 4 normalized factors:
              </p>
              <ul className="space-y-2 font-medium text-[#172033]">
                <li className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                  <span>Skill Match: 40%</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                  <span>Available Capacity Headroom: 35%</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#D97706]" />
                  <span>Calendar Schedule Freedom: 15%</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[#17243A]" />
                  <span>Task Priority Suitability: 10%</span>
                </li>
              </ul>
              <div className="pt-2">
                <Button href={`/dashboard/tasks?scope=${taskScope}`} variant="outline" size="sm" className="w-full">
                  Assign Tasks from Task Board
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Regional Branches Quick Card */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#64748B]" />
                <span className="font-semibold text-xs text-[#172033]">Branch Locations</span>
              </div>
              <Link href="/dashboard/organization" className="text-xs text-[#2563EB] font-medium hover:underline">
                View All &rarr;
              </Link>
            </div>
            <div className="space-y-2 text-xs">
              {centres.slice(0, 4).map((c: any) => (
                <Link
                  key={c._id}
                  href="/dashboard/organization"
                  className="p-2.5 rounded-md bg-[#F5F7FA] border border-[#E2E8F0] flex items-center justify-between hover:border-slate-300 transition-colors"
                >
                  <div className="min-w-0 pr-2">
                    <span className="font-medium text-[#172033] block truncate">{c.name}</span>
                    <span className="text-[11px] text-[#64748B]">{c.city || c.location}</span>
                  </div>
                  <Badge variant="outline" className="shrink-0 tabular-nums">
                    {c.totalEmployees} Staff
                  </Badge>
                </Link>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <TeamHierarchyTree />

      <CompanyNewsCard limit={5} />
    </div>
  );
}
