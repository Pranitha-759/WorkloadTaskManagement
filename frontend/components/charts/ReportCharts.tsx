'use client';

import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from 'recharts';
import { Download, Printer, Filter, AlertTriangle, CheckCircle, Clock } from 'lucide-react';
import { api } from '../../services/api';
import { Button } from '../ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '../ui/card';
import { Badge } from '../ui/badge';

const COLORS = ['#16A34A', '#2563EB', '#D97706', '#DC2626'];

export const ReportCharts: React.FC = () => {
  const [utilizationData, setUtilizationData] = useState<any[]>([]);
  const [projectEffortData, setProjectEffortData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchReports = async () => {
    try {
      setIsLoading(true);
      const [utilRes, projRes]: any = await Promise.all([
        api.get('/reports/utilization'),
        api.get('/reports/projects'),
      ]);

      if (utilRes.success) setUtilizationData(utilRes.data || []);
      if (projRes.success) setProjectEffortData(projRes.data || []);
    } catch (err) {
      console.error('Failed to load reports', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const handleExportCSV = (type: string) => {
    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem('worksphere_token') || sessionStorage.getItem('worksphere_token')
        : null;
    const configured = process.env.NEXT_PUBLIC_API_URL;
    const base =
      typeof window !== 'undefined' && (!configured || configured.includes('localhost:5000'))
        ? '/api/v1'
        : configured || 'http://127.0.0.1:5000/api/v1';
    const url = `${base}/reports/export?type=${type}${token ? `&token=${encodeURIComponent(token)}` : ''}`;
    window.open(url, '_blank');
  };

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-80 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
      </div>
    );
  }

  // Workload distribution aggregated across all departments
  const totalUnder = utilizationData.reduce((acc, d) => acc + d.underutilizedCount, 0);
  const totalBal = utilizationData.reduce((acc, d) => acc + d.balancedCount, 0);
  const totalNear = utilizationData.reduce((acc, d) => acc + d.nearCapacityCount, 0);
  const totalOver = utilizationData.reduce((acc, d) => acc + d.overloadedCount, 0);

  const workloadPieData = [
    { name: 'Underutilized (0-69%)', value: totalUnder, color: '#16A34A' },
    { name: 'Balanced (70-89%)', value: totalBal, color: '#2563EB' },
    { name: 'Near Capacity (90-100%)', value: totalNear, color: '#D97706' },
    { name: 'Overloaded (>100%)', value: totalOver, color: '#DC2626' },
  ];

  return (
    <div className="space-y-6">
      {/* Export Toolbar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-white rounded-lg border border-[#E2E8F0] print:hidden">
        <div>
          <h3 className="text-sm font-semibold text-[#172033]">Utilization &amp; Effort Exports</h3>
          <p className="text-xs text-[#64748B]">Real-time workforce utilization, team workload, and project variance</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleExportCSV('utilization')}
            className="text-xs gap-1.5"
            title="Download Department and Staff Capacity Utilization"
          >
            <Download className="h-3.5 w-3.5" />
            Utilization CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleExportCSV('teams')}
            className="text-xs gap-1.5"
            title="Download Team Task Counts and Workload Allocations"
          >
            <Download className="h-3.5 w-3.5" />
            Teams Workload CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleExportCSV('projects')}
            className="text-xs gap-1.5"
            title="Download Project Estimated vs Actual Effort Variance"
          >
            <Download className="h-3.5 w-3.5" />
            Project Variance CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleExportCSV('timesheets')}
            className="text-xs gap-1.5"
            title="Download Full Timesheet Effort Audit Trail"
          >
            <Download className="h-3.5 w-3.5" />
            Timesheets CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => handleExportCSV('at-risk')}
            className="text-xs gap-1.5 text-red-600 border-red-200 hover:bg-red-50"
            title="Download Overloaded Staff and Slipping Deadlines"
          >
            <Download className="h-3.5 w-3.5" />
            At-Risk Work CSV
          </Button>
          <Button size="sm" variant="secondary" onClick={handlePrint} className="text-xs gap-1.5 shadow-xs font-semibold">
            <Printer className="h-3.5 w-3.5" />
            Print / PDF Report
          </Button>
        </div>
      </div>

      {/* Row 1: Department Utilization & Workload Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 shadow-subtle border-slate-200">
          <CardHeader>
            <CardTitle className="text-sm font-bold text-slate-900">
              Department Average Utilization (%) vs Capacity
            </CardTitle>
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={utilizationData} margin={{ top: 20, right: 30, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="departmentName" tick={{ fontSize: 11 }} />
                <YAxis unit="%" />
                <Tooltip
                  formatter={(value: any) => [`${value}%`, 'Avg Utilization']}
                  contentStyle={{ backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0' }}
                />
                <Bar dataKey="averageUtilization" fill="#2563eb" radius={[6, 6, 0, 0]} name="Average Utilization %" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Workload Distribution Pie */}
        <Card className="shadow-subtle border-slate-200">
          <CardHeader>
            <CardTitle className="text-sm font-bold text-slate-900">Workforce Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-80 flex flex-col items-center justify-center">
            <ResponsiveContainer width="100%" height="70%">
              <PieChart>
                <Pie
                  data={workloadPieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {workloadPieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="grid grid-cols-2 gap-2 text-[11px] w-full pt-2 border-t border-slate-100">
              {workloadPieData.map((p) => (
                <div key={p.name} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                  <span className="text-slate-600 truncate">{p.name.split(' ')[0]}:</span>
                  <span className="font-bold text-slate-900">{p.value}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Estimated vs Actual Hours Variance Table */}
      <Card className="shadow-subtle border-slate-200 overflow-hidden">
        <CardHeader className="border-b border-slate-100 pb-3">
          <CardTitle className="text-sm font-bold text-slate-900">
            Project Estimated vs. Actual Logged Hours Variance
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="px-4 py-3">Project</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Tasks (Comp/Total)</th>
                <th className="px-4 py-3">Estimated Hours</th>
                <th className="px-4 py-3">Actual Hours</th>
                <th className="px-4 py-3">Variance</th>
                <th className="px-4 py-3">Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projectEffortData.map((proj) => (
                <tr key={proj.projectId} className="hover:bg-slate-50/60 transition-colors">
                  <td className="px-4 py-3">
                    <span className="font-bold text-slate-900 block">{proj.projectTitle}</span>
                    <span className="text-[10px] text-slate-400">{proj.projectKey}</span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{proj.departmentName}</td>
                  <td className="px-4 py-3">
                    <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {proj.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {proj.completedTasks} / {proj.totalTasks} ({proj.progressPercent}%)
                  </td>
                  <td className="px-4 py-3 font-semibold text-slate-800">{proj.estimatedHours}h</td>
                  <td className="px-4 py-3 font-semibold text-secondary">{proj.actualHours}h</td>
                  <td className="px-4 py-3">
                    <span
                      className={`font-bold ${
                        proj.varianceHours > 0 ? 'text-danger' : 'text-emerald-700'
                      }`}
                    >
                      {proj.varianceHours > 0 ? `+${proj.varianceHours}h` : `${proj.varianceHours}h`} ({proj.variancePercent}%)
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {proj.isAtRisk ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded-full">
                        <AlertTriangle className="h-3 w-3" /> At Risk
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                        <CheckCircle className="h-3 w-3" /> On Track
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
};

