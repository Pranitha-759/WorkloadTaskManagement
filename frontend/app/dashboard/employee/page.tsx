'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Clock,
  Calendar,
  AlertCircle,
  Briefcase,
  PlayCircle,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';
import { api } from '../../../services/api';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { AnimatedNumber } from '../../../components/ui/AnimatedNumber';
import { TaskStageStepper } from '../../../components/tasks/TaskStageStepper';
import { CompanyNewsCard } from '../../../components/announcements/CompanyNewsCard';

export default function EmployeeDashboardPage() {
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchStats = (forceFresh = false) => {
    api
      .get('/dashboard/stats', forceFresh ? { noCache: true } : { swr: true })
      .then((res: any) => {
        if (res.success) setStats(res.data);
      })
      .catch((err) => console.error(err))
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    fetchStats(false);
    const onRefresh = () => fetchStats(true);
    window.addEventListener('worksphere:refresh', onRefresh);
    return () => window.removeEventListener('worksphere:refresh', onRefresh);
  }, []);

  const handleUpdateStatus = async (taskId: string, newStatus: string) => {
    try {
      await api.patch(`/tasks/${taskId}`, { status: newStatus });
      fetchStats();
    } catch (err) {
      console.error('Failed to update status', err);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
      </div>
    );
  }

  const overview = stats?.overview || {};
  const myTasks = stats?.myTasks || [];
  const schedule = stats?.dailySchedule || [];
  const recentLeaves = stats?.recentLeaves || [];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">Personal Workspace</h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Daily schedule, logged hours, sprint tasks, and personal capacity utilization
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button href="/dashboard/timesheets" size="sm" variant="default" className="text-xs">
            <Clock className="h-3.5 w-3.5 mr-1.5" />
            Log Working Hours
          </Button>
          <Button href="/dashboard/leaves" size="sm" variant="success" className="text-xs">
            Apply for Leave
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-1">
          <span className="text-slate-500 text-xs font-medium block">Assigned Tasks</span>
          <AnimatedNumber value={overview.totalTasksCount || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-2">
          <span className="text-slate-500 text-xs font-medium block">To Do</span>
          <AnimatedNumber value={overview.pendingTasksCount || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-3">
          <span className="text-slate-500 text-xs font-medium block">In Progress</span>
          <AnimatedNumber value={overview.inProgressTasksCount || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-4">
          <span className="text-slate-500 text-xs font-medium block">Under Review</span>
          <AnimatedNumber value={overview.underReviewTasksCount || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-5">
          <span className="text-slate-500 text-xs font-medium block">Completed</span>
          <AnimatedNumber value={overview.completedTasksCount || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise ws-stagger-6">
          <span className="text-slate-500 text-xs font-medium block">Logged This Week</span>
          <AnimatedNumber value={overview.weeklyLoggedHours || 0} suffix="h" className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
      </div>

      {/* Row 2: Assigned Tasks List & Daily Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* My Tasks */}
        <Card className="lg:col-span-2 border-slate-200 min-w-0 overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <CardTitle className="text-sm font-semibold text-slate-900">Assigned Tasks ({myTasks.length})</CardTitle>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Work assigned to you with completion status and progress
              </p>
            </div>
            <Link href="/dashboard/tasks" className="text-xs text-slate-600 hover:text-slate-900 font-medium">
              Task Board &rarr;
            </Link>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs min-w-[620px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="px-4 py-2.5">Key</th>
                  <th className="px-4 py-2.5">Task Details</th>
                  <th className="px-4 py-2.5">Assigned By</th>
                  <th className="px-4 py-2.5">Progress</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Deadline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {myTasks.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-slate-400">
                      No tasks currently assigned.
                    </td>
                  </tr>
                ) : (
                  myTasks.map((t: any) => {
                    const prog = t.progress ?? (t.status === 'completed' ? 100 : t.status === 'under_review' ? 85 : t.status === 'in_progress' ? Math.max(25, Math.min(95, Math.round(((t.actualHours || 0) / (t.estimatedHours || 1)) * 100))) : 0);
                    const sSum = t.stageSummary;
                    return (
                      <tr
                        key={t._id}
                        onClick={() => router.push(`/dashboard/tasks/${t._id}`)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                        title="Open full task & stage page"
                      >
                        <td className="px-4 py-3 font-medium text-slate-900">{t.key}</td>
                        <td className="px-4 py-3 max-w-xs">
                          <span className="font-medium text-slate-900 block truncate hover:text-blue-700">{t.title}</span>
                          {t.description && (
                            <span className="text-[11px] text-slate-600 block truncate mt-0.5" title={t.description}>
                              {t.description}
                            </span>
                          )}
                          <span className="text-[10px] text-slate-400 block truncate">
                            {t.project?.title || 'General Project'} • {t.estimatedHours}h est
                            {sSum?.lastCompletedStage ? ` • Done up to: ${sSum.lastCompletedStage}` : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {t.creator ? (
                            <span className="text-xs font-medium text-slate-700">
                              {t.creator.firstName} ({t.creator.role || 'Admin'})
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">Admin</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="w-36 space-y-1.5">
                            <div className="flex justify-between text-[10px] font-bold text-slate-700">
                              <span>{prog}%</span>
                              {sSum && (
                                <span className="text-emerald-700">
                                  {sSum.completedStages}/{sSum.totalStages} Done
                                </span>
                              )}
                            </div>
                            {Array.isArray(t.stages) && t.stages.length > 0 ? (
                              <TaskStageStepper stages={t.stages} variant="mini" />
                            ) : (
                              <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ws-bar-fill ${
                                    t.status === 'completed'
                                      ? 'bg-[#16A34A]'
                                      : t.status === 'under_review'
                                      ? 'bg-[#D97706]'
                                      : t.status === 'in_progress'
                                      ? 'bg-[#2563EB]'
                                      : 'bg-slate-300'
                                  }`}
                                  style={{ width: `${prog}%` }}
                                />
                              </div>
                            )}
                            {sSum && (
                              <span className="text-[10px] text-amber-700 font-medium block truncate">
                                {sSum.pendingStages > 0
                                  ? `${sSum.pendingStages} pending${sSum.nextPendingStage ? `: ${sSum.nextPendingStage}` : ''}`
                                  : 'All stages Done'}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                          <select
                            value={t.status}
                            onChange={(e) => handleUpdateStatus(t._id, e.target.value)}
                            className="text-[11px] font-medium bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-700 focus:outline-none focus:ring-1 focus:ring-secondary capitalize"
                          >
                            <option value="todo">To Do</option>
                            <option value="in_progress">In Progress</option>
                            <option value="under_review">Under Review</option>
                            <option value="completed">Completed</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-600">
                          <span className={new Date(t.dueDate) < new Date() && t.status !== 'completed' ? 'text-red-600 font-bold' : ''}>
                            {new Date(t.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Rolling Schedule & Leave Status */}
        <div className="space-y-6">
          <Card className="shadow-subtle border-slate-200">
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="text-base font-bold text-slate-900">7-Day Capacity Forecast</CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-2.5">
              {schedule.slice(0, 7).map((d: any) => (
                <div key={d.date} className="flex items-center justify-between text-xs pb-2 border-b border-slate-100 last:border-0">
                  <div>
                    <span className="font-semibold text-slate-800 block">{d.date}</span>
                    <span className="text-[10px] text-slate-400">
                      {d.holidayName ? `🎉 ${d.holidayName}` : d.leaveType ? `🏖️ ${d.leaveType}` : d.scheduledHours === 0 ? 'Weekend / Off' : 'Working day'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-secondary block">{d.availableCapacityHours}h avail</span>
                    <span className="text-[10px] text-slate-500">{d.plannedTaskHours}h planned</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="shadow-subtle border-slate-200">
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="text-base font-bold text-slate-900">Recent Leave Status</CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-2.5">
              {recentLeaves.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No recent leave requests.</p>
              ) : (
                recentLeaves.map((l: any) => (
                  <div key={l._id} className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-slate-800 capitalize">{l.leaveType} Leave</span>
                      <span className="text-[10px] text-slate-400 block">{new Date(l.startDate).toISOString().split('T')[0]}</span>
                    </div>
                    <Badge variant={l.status === 'approved' ? 'success' : l.status === 'rejected' ? 'danger' : 'warning'}>
                      {l.status}
                    </Badge>
                  </div>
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

