'use client';

import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Clock,
  User as UserIcon,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Zap,
  ArrowRight,
  ShieldAlert,
  Flame,
  Calendar,
} from 'lucide-react';
import { api } from '../../services/api';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

export const AtRiskAlertsView: React.FC = () => {
  const [data, setData] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  const fetchAlerts = async () => {
    try {
      if (!data) setIsLoading(true);
      const res: any = await api.get('/alerts/at-risk', { swr: true, ttlMs: 30000 });
      if (res.success && res.data) {
        setData(res.data);
      }
    } catch (err) {
      console.error('Failed to load at-risk alerts', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
  }, []);

  const handleRunScan = async () => {
    try {
      setIsScanning(true);
      setScanMessage(null);
      const res: any = await api.post('/alerts/scan', {});
      if (res.success) {
        setData(res.data);
        setScanMessage('Proactive risk scan complete. Alerts updated and dispatched to managers.');
        setTimeout(() => setScanMessage(null), 5000);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to trigger scan');
    } finally {
      setIsScanning(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-72 items-center justify-center">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
          <p className="text-xs text-slate-500">Scanning workload commitments, deadlines, and project risks...</p>
        </div>
      </div>
    );
  }

  const summary = data?.summary || {
    totalAlerts: 0,
    overloadedEmployeesCount: 0,
    overdueTasksCount: 0,
    approachingDeadlineTasksCount: 0,
    blockedTasksCount: 0,
    atRiskProjectsCount: 0,
  };

  const overloadedEmployees = data?.overloadedEmployees || [];
  const deadlineRiskTasks = data?.deadlineRiskTasks || [];
  const atRiskProjects = data?.atRiskProjects || [];

  return (
    <div className="space-y-6">
      {/* Alert Header Strip with Manual Scan Trigger */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 sm:p-5 bg-white rounded-lg border border-[#E2E8F0] border-l-4 border-l-[#DC2626]">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-md bg-red-50 border border-red-200 text-[#DC2626] flex items-center justify-center shrink-0">
            <AlertTriangle className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold text-[#172033]">
              Overload &amp; Deadline Risk Monitor
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Tracks over-allocated staff (&gt;100%), upcoming 48h deadlines, and blocked project deliverables
            </p>
          </div>
        </div>

        <Button
          onClick={handleRunScan}
          disabled={isScanning}
          variant="danger"
          size="sm"
          className="gap-1.5 shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          {isScanning ? 'Scanning Organization...' : 'Run Risk Scan'}
        </Button>
      </div>

      {scanMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-[#16A34A] font-medium flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {scanMessage}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Total Active Alerts</p>
          <p className={`text-[22px] font-semibold tabular-nums mt-1 ${summary.totalAlerts > 0 ? 'text-[#DC2626]' : 'text-[#172033]'}`}>
            {summary.totalAlerts}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Overloaded Staff (&gt;100%)</p>
          <p className={`text-[22px] font-semibold tabular-nums mt-1 ${summary.overloadedEmployeesCount > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
            {summary.overloadedEmployeesCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Overdue Tasks</p>
          <p className={`text-[22px] font-semibold tabular-nums mt-1 ${summary.overdueTasksCount > 0 ? 'text-[#DC2626]' : 'text-[#172033]'}`}>
            {summary.overdueTasksCount}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">Deadlines &lt; 48 Hours</p>
          <p className="text-[22px] font-semibold tabular-nums text-[#D97706] mt-1">{summary.approachingDeadlineTasksCount}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-[#64748B]">At-Risk Projects</p>
          <p className="text-[22px] font-semibold tabular-nums text-[#2563EB] mt-1">{summary.atRiskProjectsCount}</p>
        </Card>
      </div>

      {/* 1. Overloaded Employees Section */}
      <Card className="overflow-hidden">
        <CardHeader className="bg-[#F5F7FA] border-b border-[#E2E8F0] px-5 py-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#DC2626]" />
              <CardTitle className="text-sm font-semibold text-[#172033]">
                Over-Utilized Employees Exceeding Capacity ({overloadedEmployees.length})
              </CardTitle>
            </div>
            <span className="text-xs font-medium text-[#DC2626]">Reassignment Recommended</span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {overloadedEmployees.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">
              No employees are currently allocated above 100% capacity.
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {overloadedEmployees.map((o: any) => (
                <div key={o.employeeId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F5F7FA]/70">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-semibold text-[#172033] text-xs">{o.fullName}</h4>
                      <Badge variant="danger">{o.utilizationPercentage}% Capacity</Badge>
                      <span className="text-xs text-[#DC2626] font-semibold tabular-nums">+{o.overloadHours}h Over</span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      {o.title} &bull; {o.departmentName} &bull; {o.plannedHours}h committed vs {o.availableCapacityHours}h capacity
                    </p>
                    <p className="text-xs text-[#172033] mt-1.5 bg-[#F5F7FA] border border-[#E2E8F0] px-2.5 py-1.5 rounded-md">
                      {o.recommendation}
                    </p>
                  </div>

                  <Button size="sm" variant="outline" href="/dashboard/tasks" className="text-xs shrink-0">
                    Rebalance Tasks
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 2. Deadline Risk Tasks Section */}
      <Card className="overflow-hidden">
        <CardHeader className="bg-[#F5F7FA] border-b border-[#E2E8F0] px-5 py-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#D97706]" />
              <CardTitle className="text-sm font-semibold text-[#172033]">
                Tasks Approaching or Past Deadlines ({deadlineRiskTasks.length})
              </CardTitle>
            </div>
            <span className="text-xs font-medium text-[#64748B]">Milestone Watch</span>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {deadlineRiskTasks.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#64748B]">
              All tracked tasks are currently within due date boundaries.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-[#F5F7FA] border-b border-[#E2E8F0] text-[#64748B] font-medium">
                    <th className="px-4 py-2.5">Task Key</th>
                    <th className="px-4 py-2.5">Title</th>
                    <th className="px-4 py-2.5">Assignee</th>
                    <th className="px-4 py-2.5">Due Date</th>
                    <th className="px-4 py-2.5">Risk Severity</th>
                    <th className="px-4 py-2.5 text-right">Remaining</th>
                    <th className="px-4 py-2.5">Recommendation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {deadlineRiskTasks.map((t: any) => (
                    <tr key={t.taskId} className="hover:bg-[#F5F7FA]/70 transition-colors">
                      <td className="px-4 py-3 font-mono font-semibold text-[#2563EB] whitespace-nowrap">{t.key}</td>
                      <td className="px-4 py-3 font-medium text-[#172033]">{t.title}</td>
                      <td className="px-4 py-3 text-[#64748B] whitespace-nowrap">
                        {t.assignee?.fullName || <Badge variant="warning">Unassigned</Badge>}
                      </td>
                      <td className="px-4 py-3 text-[#64748B] tabular-nums whitespace-nowrap">
                        {new Date(t.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge
                          variant={
                            t.riskSeverity === 'critical'
                              ? 'danger'
                              : t.riskSeverity === 'high'
                              ? 'warning'
                              : 'secondary'
                          }
                        >
                          {t.riskType.replace('_', ' ').toUpperCase()}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right text-[#172033] font-medium tabular-nums whitespace-nowrap">{t.remainingHours}h left</td>
                      <td className="px-4 py-3 text-[#64748B] text-xs">{t.recommendation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
