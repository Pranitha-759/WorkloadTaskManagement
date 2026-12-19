'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  MapPin,
  Building2,
  Users,
  Clock,
  Layers,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Briefcase,
  Activity,
} from 'lucide-react';
import { api } from '../../services/api';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogContent } from '../ui/dialog';
import { Badge } from '../ui/badge';
import { UserAvatar } from '../ui/UserAvatar';

interface MemberPreview {
  _id: string;
  fullName: string;
  title?: string;
  avatar?: string;
  utilizationPercentage?: number;
  workloadLevel?: string;
}

interface MemberWorkloadModalProps {
  employeeId: string | null;
  preview?: MemberPreview | null;
  onClose: () => void;
}

export const MemberWorkloadModal: React.FC<MemberWorkloadModalProps> = ({
  employeeId,
  preview,
  onClose,
}) => {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!employeeId) {
      setData(null);
      setError(null);
      return;
    }

    let cancelled = false;
    const loadDetails = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const res: any = await api.get(`/workload/${employeeId}`, { noCache: true });
        if (!cancelled) {
          if (res?.success && res?.data) {
            setData(res.data);
          } else {
            setError(res?.message || 'Unable to load member workload details');
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.response?.data?.message || err?.message || 'Failed to fetch workload breakdown');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadDetails();
    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  const getUtilBadgeStyle = (util: number) => {
    if (util > 100) return 'bg-red-100 text-red-800 border-red-200';
    if (util >= 90) return 'bg-amber-100 text-amber-900 border-amber-200';
    if (util >= 70) return 'bg-blue-100 text-blue-800 border-blue-200';
    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  };

  const getUtilLabel = (level?: string) => {
    switch (level) {
      case 'overloaded':
        return 'Overloaded (>100%)';
      case 'near_capacity':
        return 'Near Capacity (90-100%)';
      case 'balanced':
        return 'Balanced (70-89%)';
      case 'underutilized':
        return 'Underutilized (<70%)';
      default:
        return level || 'Active';
    }
  };

  const getStageBadge = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'submitted':
        return 'bg-amber-100 text-amber-900 border-amber-200';
      default:
        return 'bg-blue-100 text-blue-800 border-blue-200';
    }
  };

  const getStageStatusText = (status: string) => {
    if (status === 'completed') return 'Done & Accepted';
    if (status === 'submitted') return 'Submitted (Awaiting Review)';
    return 'Active / In Progress';
  };

  const emp = data?.employee;
  const metrics = data?.metrics;
  const tasks: any[] = data?.tasks || [];

  const displayName = emp?.fullName || preview?.fullName || 'Team Member';
  const displayTitle = emp?.title || preview?.title || '';
  const displayAvatar = emp?.avatar || preview?.avatar;
  const displayUtil = metrics?.utilizationPercentage ?? preview?.utilizationPercentage ?? 0;
  const displayLevel = metrics?.workloadLevel || preview?.workloadLevel;

  const occupiedPctOfCap =
    metrics && metrics.availableCapacityHours > 0
      ? Math.min(100, Math.round((metrics.occupiedHours / metrics.availableCapacityHours) * 100))
      : Math.min(100, Math.round(displayUtil));

  return (
    <Dialog open={!!employeeId} onOpenChange={(open) => !open && onClose()} maxWidthClassName="max-w-3xl">
      <DialogHeader className="pr-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <UserAvatar src={displayAvatar} name={displayName} size="md" />
            <div>
              <DialogTitle className="text-lg leading-tight">{displayName}</DialogTitle>
              <DialogDescription className="text-xs mt-0.5">
                {displayTitle}
                {emp?.email ? ` • ${emp.email}` : ''}
              </DialogDescription>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-center">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold ${getUtilBadgeStyle(
                displayUtil
              )}`}
            >
              <Activity className="h-3.5 w-3.5" />
              {displayUtil}% Utilized • {getUtilLabel(displayLevel)}
            </span>
          </div>
        </div>
      </DialogHeader>

      <DialogContent className="space-y-5 pt-4">
        {isLoading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="flex flex-col items-center gap-2">
              <div className="h-7 w-7 animate-spin rounded-full border-3 border-blue-600 border-t-transparent" />
              <p className="text-xs text-slate-500">Loading location, active task stages, and time occupied...</p>
            </div>
          </div>
        ) : error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-xs text-red-700">{error}</div>
        ) : data ? (
          <>
            {/* 1. Where They Are Working */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Where They Are Working
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="flex items-start gap-2.5 bg-white p-3 rounded-lg border border-slate-200/80">
                  <MapPin className="h-4 w-4 text-blue-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase font-semibold text-slate-400">Delivery Centre</p>
                    <p className="font-semibold text-slate-900 truncate">{emp?.centreName || 'Not assigned'}</p>
                    {emp?.centreLocation && (
                      <p className="text-[11px] text-slate-500 truncate">{emp.centreLocation}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-2.5 bg-white p-3 rounded-lg border border-slate-200/80">
                  <Building2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase font-semibold text-slate-400">Department</p>
                    <p className="font-semibold text-slate-900 truncate">{emp?.departmentName || 'General'}</p>
                    <p className="text-[11px] text-slate-500 capitalize">{emp?.role || 'employee'} role</p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 bg-white p-3 rounded-lg border border-slate-200/80">
                  <Users className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase font-semibold text-slate-400">
                      Teams ({emp?.teams?.length || 0})
                    </p>
                    {emp?.teams && emp.teams.length > 0 ? (
                      <div className="space-y-0.5 mt-0.5">
                        {emp.teams.map((t: any) => (
                          <p key={t.teamId} className="font-semibold text-slate-900 truncate text-[11px]">
                            {t.teamName}{' '}
                            <span className="font-normal text-slate-500">
                              ({t.roleInTeam}, {t.allocationPercentage}%)
                            </span>
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p className="text-slate-500 font-medium">No active team</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Utilization & Time Occupied */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-blue-600" />
                  Weekly Time Occupied &amp; Capacity ({data.period?.startDate} to {data.period?.endDate})
                </h4>
                <span className="text-xs font-semibold text-slate-700">
                  {metrics.occupiedHours}h occupied of {metrics.availableCapacityHours}h weekly capacity
                </span>
              </div>

              {/* Capacity Progress Bar */}
              <div>
                <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden border border-slate-200/70">
                  <div
                    className={`h-full rounded-full transition-all ${
                      displayUtil > 100
                        ? 'bg-red-500'
                        : displayUtil >= 90
                        ? 'bg-amber-500'
                        : displayUtil >= 70
                        ? 'bg-blue-600'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${occupiedPctOfCap}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1.5">
                  <span>
                    <strong className="text-slate-800">{metrics.occupiedHours}h</strong> occupied this week (
                    <strong className="text-slate-800">{displayUtil}%</strong> utilization)
                  </span>
                  <span>
                    <strong className="text-emerald-700">{metrics.freeHours}h</strong> available / free capacity
                  </span>
                </div>
              </div>

              {/* 4 Metric Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                <div className="rounded-lg bg-blue-50/70 border border-blue-100 p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase text-blue-700">Time Occupied (Week)</p>
                  <p className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
                    {metrics.occupiedHours}h
                  </p>
                  <p className="text-[10px] text-slate-500">out of {metrics.availableCapacityHours}h cap</p>
                </div>

                <div className="rounded-lg bg-emerald-50/70 border border-emerald-100 p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase text-emerald-700">Free Capacity</p>
                  <p className="text-base font-bold text-emerald-800 mt-0.5 tabular-nums">
                    {metrics.freeHours}h
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Sched {metrics.scheduledHours}h
                    {metrics.leaveHours > 0 ? ` - ${metrics.leaveHours}h leave` : ''}
                    {metrics.holidayHours > 0 ? ` - ${metrics.holidayHours}h hol` : ''}
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Active Workload Hours</p>
                  <p className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
                    {metrics.remainingHours}h left
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {metrics.estimatedHours}h est • {metrics.actualLoggedHours}h logged
                  </p>
                </div>

                <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-2.5 text-center">
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Task Count</p>
                  <p className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
                    {metrics.activeTasks} Active
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {metrics.completedTasks} done •{' '}
                    <span className={metrics.overdueTasks > 0 ? 'text-red-600 font-semibold' : ''}>
                      {metrics.overdueTasks} overdue
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* 3. Active Tasks & Current Stages */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Layers className="h-3.5 w-3.5 text-blue-600" />
                  Assigned Work &amp; Current Execution Stage ({tasks.length})
                </h4>
              </div>

              {tasks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  No tasks or stage ownerships currently assigned to {displayName}.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {tasks.map((task) => {
                    const isOverdue =
                      task.status !== 'completed' &&
                      task.dueDate &&
                      new Date(task.dueDate).getTime() < Date.now();
                    const stageSummary = task.stageSummary;

                    return (
                      <div
                        key={task._id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 hover:border-blue-300 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                                {task.key}
                              </span>
                              <Link
                                href={`/dashboard/tasks/${task._id}`}
                                className="text-xs font-bold text-slate-900 hover:text-blue-700 inline-flex items-center gap-1"
                              >
                                <span className="truncate max-w-[320px]">{task.title}</span>
                                <ExternalLink className="h-3 w-3 shrink-0" />
                              </Link>
                              <Badge variant="outline" className="text-[10px] capitalize">
                                {task.assignmentRole}
                              </Badge>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 mt-1">
                              {task.projectName && (
                                <span className="inline-flex items-center gap-1">
                                  <Briefcase className="h-3 w-3 text-slate-400" />
                                  <strong className="text-slate-700">{task.projectName}</strong>
                                </span>
                              )}
                              {task.teamName && <span>• {task.teamName}</span>}
                              {task.dueDate && (
                                <span className={isOverdue ? 'text-red-600 font-semibold' : ''}>
                                  • Due {new Date(task.dueDate).toLocaleDateString()}
                                  {isOverdue ? ' (Overdue)' : ''}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {task.status.replace('_', ' ')}
                            </span>
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-slate-700 tabular-nums">
                              {task.actualHours}h / {task.estimatedHours}h
                            </span>
                          </div>
                        </div>

                        {/* Stage Details */}
                        <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-2">
                          {task.currentStage ? (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-semibold text-slate-700">
                                  Stage {task.currentStage.order}/{stageSummary?.totalStages || 4}:{' '}
                                  <span className="text-slate-900">{task.currentStage.title}</span>
                                </span>
                                {task.currentStage.stakeholderRole && (
                                  <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                    {task.currentStage.stakeholderRole}
                                  </span>
                                )}
                              </div>

                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border self-start sm:self-center ${getStageBadge(
                                  task.currentStage.status
                                )}`}
                              >
                                {task.currentStage.status === 'completed' ? (
                                  <CheckCircle2 className="h-3 w-3" />
                                ) : (
                                  <AlertTriangle className="h-3 w-3" />
                                )}
                                {getStageStatusText(task.currentStage.status)}
                              </span>
                            </div>
                          ) : null}

                          {stageSummary && (
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-emerald-500 rounded-full"
                                  style={{ width: `${stageSummary.percentage || 0}%` }}
                                />
                              </div>
                              <span className="text-[10px] font-semibold text-slate-500 tabular-nums shrink-0">
                                {stageSummary.completedStages}/{stageSummary.totalStages} stages done (
                                {stageSummary.percentage}%)
                              </span>
                            </div>
                          )}

                          {task.employeeStages && task.employeeStages.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <span className="text-[10px] font-semibold text-slate-400">Assigned stages:</span>
                              {task.employeeStages.map((st: any) => (
                                <span
                                  key={`${task._id}-st-${st.order}`}
                                  className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${getStageBadge(
                                    st.status
                                  )}`}
                                >
                                  S{st.order}: {st.title} ({st.status})
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
};
