'use client';

import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle,
  HelpCircle,
  ChevronRight,
  Calendar,
  Clock,
  Briefcase,
  Layers,
} from 'lucide-react';
import { api } from '../../services/api';
import { HeatmapRow, WorkloadCell } from '../../types';
import { Badge } from '../ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Dialog, DialogHeader, DialogTitle, DialogContent, DialogDescription } from '../ui/dialog';
import { AnimatedNumber } from '../ui/AnimatedNumber';
import { UserAvatar } from '../ui/UserAvatar';
import { MemberWorkloadModal } from '../workload/MemberWorkloadModal';

export const WorkloadHeatmap: React.FC = () => {
  const [daysRange, setDaysRange] = useState<7 | 14 | 30>(14);
  const [data, setData] = useState<{
    rows: HeatmapRow[];
    summary: any;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedCell, setSelectedCell] = useState<{
    employeeName: string;
    title: string;
    cell: WorkloadCell;
  } | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<{
    _id: string;
    fullName: string;
    title?: string;
    avatar?: string;
    utilizationPercentage?: number;
    workloadLevel?: string;
  } | null>(null);

  const fetchHeatmap = async (range: 7 | 14 | 30 = daysRange) => {
    try {
      if (data) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      const res: any = await api.get(`/workload/heatmap?days=${range}`, { noCache: true });
      if (res.success) {
        setData(res.data);
      }
    } catch (err) {
      console.error('Failed to load workload heatmap', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchHeatmap(daysRange);
  }, [daysRange]);

  const getCellBgColor = (level: string, util: number) => {
    if (util === 0) return 'bg-slate-50 text-slate-400 border-slate-100 hover:bg-slate-100';
    switch (level) {
      case 'underutilized':
        return 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100';
      case 'balanced':
        return 'bg-blue-50 text-blue-800 border-blue-200 hover:bg-blue-100';
      case 'near_capacity':
        return 'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100 font-medium';
      case 'overloaded':
        return 'bg-red-100 text-red-900 border-red-300 hover:bg-red-200 font-semibold';
      default:
        return 'bg-slate-50 text-slate-600 border-slate-200';
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
          <p className="text-sm text-slate-500">Calculating organization capacity & workload matrix...</p>
        </div>
      </div>
    );
  }

  if (!data || !data.rows || data.rows.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 p-12 text-center">
        <Layers className="mx-auto h-12 w-12 text-slate-300" />
        <h3 className="mt-4 text-base font-semibold text-slate-800">No active workload data found</h3>
        <p className="mt-1 text-sm text-slate-500">Ensure employees and tasks are created in the database.</p>
      </div>
    );
  }

  const { rows, summary } = data;
  const daysHeader = rows[0]?.cells || [];

  return (
    <div className="space-y-6">
      {/* Workload Summary KPI Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="p-3.5 border-slate-200 bg-white ws-interactive-card ws-fade-rise ws-stagger-1">
          <p className="text-xs font-medium text-slate-500">Total Workforce</p>
          <AnimatedNumber value={summary?.totalEmployees || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 border-slate-200 bg-white ws-interactive-card ws-fade-rise ws-stagger-2">
          <p className="text-xs font-medium text-slate-500">Avg Utilization</p>
          <AnimatedNumber value={summary?.averageUtilization || 0} suffix="%" className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 border-slate-200 bg-white ws-interactive-card ws-fade-rise ws-stagger-3">
          <p className="text-xs font-medium text-slate-500">Underutilized</p>
          <AnimatedNumber value={summary?.underutilizedCount || 0} className="text-xl font-semibold text-emerald-700 mt-1 block" />
        </Card>
        <Card className="p-3.5 border-slate-200 bg-white ws-interactive-card ws-fade-rise ws-stagger-4">
          <p className="text-xs font-medium text-slate-500">Balanced</p>
          <AnimatedNumber value={summary?.balancedCount || 0} className="text-xl font-semibold text-slate-900 mt-1 block" />
        </Card>
        <Card className="p-3.5 border-slate-200 bg-white ws-interactive-card ws-fade-rise ws-stagger-5">
          <p className="text-xs font-medium text-slate-500">Near Capacity</p>
          <AnimatedNumber value={summary?.nearCapacityCount || 0} className="text-xl font-semibold text-amber-700 mt-1 block" />
        </Card>
        <Card className="p-3.5 border-slate-200 bg-white ws-interactive-card ws-fade-rise ws-stagger-6">
          <p className="text-xs font-medium text-slate-500">Overloaded</p>
          <AnimatedNumber value={summary?.overloadedCount || 0} className="text-xl font-semibold text-red-600 mt-1 block" />
        </Card>
      </div>

      {/* Interactive Workload Heatmap Card */}
      <Card className="shadow-subtle border-slate-200">
        <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <CardTitle className="text-base font-bold text-slate-900">Workforce Utilization Heatmap</CardTitle>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                {daysRange}-Day View
              </span>
              {isRefreshing && (
                <span className="text-[11px] font-medium text-[#2563EB]">
                  Refreshing...
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any daily cell to inspect planned tasks, capacity breakdown, approved leaves, and public holidays.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {/* Window Range Switcher: 7 / 14 / 30 Days */}
            <div
              role="group"
              aria-label="Heatmap horizon"
              className="inline-flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200"
            >
              {([7, 14, 30] as const).map((dOpt) => (
                <button
                  key={dOpt}
                  type="button"
                  onClick={() => setDaysRange(dOpt)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                    daysRange === dOpt
                      ? 'bg-white text-[#17243A] shadow-2xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {dOpt} Days
                </button>
              ))}
            </div>

            {/* Legend */}
            <div className="hidden lg:flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-emerald-100 border border-emerald-300" />
                Underutilized
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-blue-100 border border-blue-300" />
                Balanced
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-amber-200 border border-amber-400" />
                Near Capacity
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-red-500 border border-red-600" />
                Overloaded
              </span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="sticky left-0 bg-slate-50 z-10 px-4 py-3 min-w-[200px] border-r border-slate-200">
                  Employee / Role
                </th>
                <th className="px-3 py-3 text-center min-w-[78px] border-r border-slate-200">
                  {daysRange}D Avg %
                </th>
                {daysHeader.map((d) => {
                  const dayName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.dayOfWeek];
                  const dateShort = d.date.slice(5); // MM-DD
                  return (
                    <th key={d.date} className="px-2 py-2 text-center min-w-[65px] font-medium">
                      <div className="font-semibold text-slate-800">{dayName}</div>
                      <div className="text-[10px] text-slate-400">{dateShort}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, rowIdx) => (
                <tr
                  key={row.employeeId}
                  style={{ animationDelay: `${Math.min(rowIdx * 35, 240)}ms` }}
                  className="hover:bg-slate-50/60 transition-colors ws-fade-rise"
                >
                  {/* Sticky Employee Name Column */}
                  <td
                    onClick={() =>
                      setSelectedEmployee({
                        _id: row.employeeId,
                        fullName: row.employeeName,
                        title: row.title,
                        avatar: row.avatar,
                        utilizationPercentage: row.weeklyAverageUtilization,
                        workloadLevel: row.workloadLevel,
                      })
                    }
                    title={`Click to view ${row.employeeName}'s work location, active stage & time occupied`}
                    className="sticky left-0 bg-white z-10 px-4 py-2.5 border-r border-slate-200 font-medium cursor-pointer hover:bg-blue-50/50 transition-colors"
                  >
                    <div className="flex items-center gap-2.5">
                      <UserAvatar src={row.avatar} name={row.employeeName} size="sm" />
                      <div className="truncate max-w-[140px]">
                        <p className="font-semibold text-slate-900 hover:text-blue-700 truncate leading-tight">
                          {row.employeeName}
                        </p>
                        <p className="text-[10px] text-slate-400 truncate">{row.departmentName}</p>
                      </div>
                    </div>
                  </td>

                  {/* Average Utilization Badge */}
                  <td className="px-3 py-2.5 text-center border-r border-slate-200">
                    <Badge variant={row.workloadLevel as any} className="font-bold">
                      {row.weeklyAverageUtilization}%
                    </Badge>
                  </td>

                  {/* Day Cells */}
                  {row.cells.map((cell) => {
                    return (
                      <td key={cell.date} className="p-1 text-center">
                        <button
                          onClick={() =>
                            setSelectedCell({
                              employeeName: row.employeeName,
                              title: row.title,
                              cell,
                            })
                          }
                          className={`w-full py-2 px-1 rounded-md border text-xs font-semibold transition-transform active:scale-95 flex flex-col items-center justify-center ${getCellBgColor(
                            cell.workloadLevel,
                            cell.utilizationPercentage
                          )}`}
                          title={`Click to view tasks and capacity for ${cell.date}`}
                        >
                          <span>{cell.utilizationPercentage}%</span>
                          {cell.leave && (
                            <span
                              className={`text-[9px] uppercase font-bold ${
                                cell.leave === 'wfh' ? 'text-emerald-700' : 'text-blue-700'
                              }`}
                            >
                              {cell.leave === 'wfh' ? 'WFH' : 'Leave'}
                            </span>
                          )}
                          {cell.holiday && <span className="text-[9px] uppercase font-bold text-purple-700">Hol</span>}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Cell Drill-down Dialog */}
      <Dialog open={!!selectedCell} onOpenChange={(open) => !open && setSelectedCell(null)}>
        {selectedCell && (
          <div>
            <DialogHeader>
              <div className="flex items-center justify-between">
                <div>
                  <DialogTitle>{selectedCell.employeeName}</DialogTitle>
                  <DialogDescription className="text-xs">
                    {selectedCell.title} &bull; Workload for Date: <span className="font-semibold text-slate-900">{selectedCell.cell.date}</span>
                  </DialogDescription>
                </div>
                <Badge variant={selectedCell.cell.workloadLevel as any} className="text-sm px-3 py-1">
                  {selectedCell.cell.utilizationPercentage}% Utilized
                </Badge>
              </div>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {/* Capacity Breakdown Stats */}
              <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 rounded-lg text-center text-xs">
                <div>
                  <span className="text-slate-400 block">Scheduled</span>
                  <span className="font-bold text-slate-800 text-sm">{selectedCell.cell.scheduledHours} hrs</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Available</span>
                  <span className="font-bold text-emerald-700 text-sm">{selectedCell.cell.availableCapacityHours} hrs</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Planned</span>
                  <span className="font-bold text-secondary text-sm">{selectedCell.cell.plannedHours} hrs</span>
                </div>
              </div>

              {/* Special Events (Leave or Holiday) */}
              {(selectedCell.cell.holiday || selectedCell.cell.leave) && (
                <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg text-xs space-y-1">
                  {selectedCell.cell.holiday && (
                    <p className="text-blue-900 font-semibold">
                      🎉 Public Holiday: {selectedCell.cell.holiday} (0 hrs scheduled)
                    </p>
                  )}
                  {selectedCell.cell.leave && (
                    <p className="text-blue-900 font-semibold">
                      {selectedCell.cell.leave === 'wfh'
                        ? '🏠 Approved Work From Home (WFH — Remote • Full working capacity)'
                        : `🏖️ Approved Leave: ${selectedCell.cell.leave}`}
                    </p>
                  )}
                </div>
              )}

              {/* Assigned Tasks on This Day */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Active Tasks on This Date ({selectedCell.cell.tasksCount})
                </h4>
                {selectedCell.cell.tasks.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No tasks scheduled for this day.</p>
                ) : (
                  <div className="space-y-2">
                    {selectedCell.cell.tasks.map((task) => (
                      <div
                        key={task._id}
                        className="flex items-center justify-between p-3 rounded-lg border border-slate-100 bg-white hover:border-slate-200 transition-colors"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-secondary">{task.key}</span>
                            <span className="text-xs font-semibold text-slate-800">{task.title}</span>
                          </div>
                          <span className="text-[11px] text-slate-400">Due: {task.dueDate}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {task.status}
                          </span>
                          <span className="text-[11px] uppercase font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700">
                            {task.priority}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Dialog>

      <MemberWorkloadModal
        employeeId={selectedEmployee?._id || null}
        preview={selectedEmployee}
        onClose={() => setSelectedEmployee(null)}
      />
    </div>
  );
};

