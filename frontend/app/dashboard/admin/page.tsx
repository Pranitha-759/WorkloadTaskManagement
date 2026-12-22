'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Users,
  Building2,
  FolderGit2,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Layers,
  ArrowUpRight,
  ShieldAlert,
  UserPlus,
  History,
  Plus,
  MapPin,
  CheckSquare,
  Search,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  Legend,
} from 'recharts';
import { api } from '../../../services/api';
import { useAuthStore } from '../../../store/useAuthStore';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { AnimatedNumber } from '../../../components/ui/AnimatedNumber';
import { CreateUserModal } from '../../../components/admin/CreateUserModal';
import { EditTaskModal, DeleteTaskDialog } from '../../../components/tasks/EditTaskModal';
import { CompanyNewsCard } from '../../../components/announcements/CompanyNewsCard';
import { TeamHierarchyTree } from '../../../components/organization/TeamHierarchyTree';
import { UserAvatar } from '../../../components/ui/UserAvatar';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../../components/ui/dialog';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function AdminDashboardPage() {
  const { user } = useAuthStore();
  const isRealAdmin = user?.role === 'admin';

  const [stats, setStats] = useState<any>(null);
  const [utilizationData, setUtilizationData] = useState<any[]>([]);
  const [trendsRaw, setTrendsRaw] = useState<any[]>([]);
  const [centres, setCentres] = useState<any[]>([]);
  const [departmentsMeta, setDepartmentsMeta] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters & Pagination
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [deptSearch, setDeptSearch] = useState<string>('');
  const [taskSearch, setTaskSearch] = useState<string>('');
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>('all');
  const [taskPage, setTaskPage] = useState<number>(1);
  const TASKS_PER_PAGE = 6;

  // Modals
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [editingTask, setEditingTask] = useState<any | null>(null);
  const [deletingTask, setDeletingTask] = useState<any | null>(null);
  const [createdBanner, setCreatedBanner] = useState<string | null>(null);
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [managersList, setManagersList] = useState<any[]>([]);
  const [projectForm, setProjectForm] = useState({
    title: '',
    key: '',
    departmentId: '',
    managerId: '',
    priority: 'high',
    estimatedHours: 120,
    startDate: new Date().toISOString().split('T')[0],
    targetEndDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
  });
  const [isSubmittingProject, setIsSubmittingProject] = useState(false);

  // Interactive KPI Drill-Down Modal (Employees | Centres | Departments | Teams | Projects | Tasks)
  const [kpiModalType, setKpiModalType] = useState<
    'employees' | 'centres' | 'departments' | 'teams' | 'projects' | 'total_tasks' | 'active_tasks' | 'overdue_tasks' | null
  >(null);
  const [kpiModalSearch, setKpiModalSearch] = useState('');
  const [kpiModalLoading, setKpiModalLoading] = useState(false);
  const [kpiModalItems, setKpiModalItems] = useState<any[]>([]);

  const fetchDashboard = (forceFresh = false) => {
    const opts = forceFresh ? { noCache: true } : { swr: true, ttlMs: 60000 };
    api
      .get('/dashboard/stats', opts)
      .then((res: any) => {
        if (res.success) setStats(res.data);
      })
      .catch((err) => console.error(err))
      .finally(() => setIsLoading(false));

    // Stream secondary analytics & branch metadata without blocking the primary dashboard UI
    Promise.all([
      api.get('/reports/utilization', opts).then((res: any) => res.success && setUtilizationData(res.data || [])).catch(() => null),
      api.get('/reports/trends', opts).then((res: any) => res.success && setTrendsRaw(res.data || [])).catch(() => null),
      api.get('/centres', { ttlMs: 120000, swr: true }).then((res: any) => res.success && setCentres(res.data || [])).catch(() => null),
      api.get('/departments', { ttlMs: 120000, swr: true }).then((res: any) => res.success && setDepartmentsMeta(res.data || [])).catch(() => null),
    ]).catch(() => null);
  };

  useEffect(() => {
    fetchDashboard(false);
    const onRefresh = () => fetchDashboard(true);
    window.addEventListener('worksphere:refresh', onRefresh);
    return () => window.removeEventListener('worksphere:refresh', onRefresh);
  }, []);

  const filterTasksForKpiType = (
    tasks: any[],
    type: 'total_tasks' | 'active_tasks' | 'overdue_tasks'
  ) => {
    const now = Date.now();
    if (type === 'active_tasks') {
      return tasks.filter((t) => ['todo', 'in_progress', 'under_review', 'blocked'].includes(t.status));
    }
    if (type === 'overdue_tasks') {
      return tasks.filter(
        (t) => t.status !== 'completed' && t.dueDate && new Date(t.dueDate).getTime() < now
      );
    }
    return tasks;
  };

  const openKpiModal = async (
    type: 'employees' | 'centres' | 'departments' | 'teams' | 'projects' | 'total_tasks' | 'active_tasks' | 'overdue_tasks'
  ) => {
    setKpiModalType(type);
    setKpiModalSearch('');

    if (type === 'total_tasks' || type === 'active_tasks' || type === 'overdue_tasks') {
      const seedTasks = filterTasksForKpiType(stats?.recentTasks || [], type);
      setKpiModalItems(seedTasks);
      setKpiModalLoading(seedTasks.length === 0);
      try {
        const res: any = await api.get('/tasks', { swr: true, ttlMs: 30000 });
        if (res?.success) {
          setKpiModalItems(filterTasksForKpiType(res.data || [], type));
        }
      } catch (err) {
        console.error('Failed to load KPI tasks:', err);
      } finally {
        setKpiModalLoading(false);
      }
      return;
    }

    setKpiModalLoading(true);
    try {
      if (type === 'employees') {
        const res: any = await api.get('/users', { swr: true });
        setKpiModalItems(res?.success ? res.data || [] : []);
      } else if (type === 'centres') {
        const res: any = await api.get('/centres/summary', { swr: true });
        setKpiModalItems(res?.success ? res.data || [] : []);
      } else if (type === 'departments') {
        const res: any = await api.get('/departments', { swr: true });
        const list = res?.success ? res.data || [] : departmentsMeta;
        const bdMap = new Map((stats?.departmentBreakdown || []).map((d: any) => [d.departmentId, d]));
        setKpiModalItems(
          list.map((d: any) => {
            const metrics: any = bdMap.get(d._id) || {};
            return {
              ...d,
              memberCount: metrics.memberCount ?? 0,
              totalTasks: metrics.totalTasks ?? 0,
              activeTasks: metrics.activeTasks ?? 0,
            };
          })
        );
      } else if (type === 'teams') {
        const [teamsRes, wlRes]: any = await Promise.all([
          api.get('/teams', { swr: true }),
          api.get('/workload/teams', { swr: true }).catch(() => ({ success: false, data: [] })),
        ]);
        const teamList = teamsRes?.success ? teamsRes.data || [] : [];
        const wlMap = new Map((wlRes?.data || []).map((w: any) => [w.teamId || w.team?._id || w._id, w]));
        setKpiModalItems(
          teamList.map((t: any) => {
            const wl: any = wlMap.get(t._id) || {};
            return {
              ...t,
              membersCount: wl.metrics?.memberCount ?? wl.metrics?.membersCount ?? wl.members?.length ?? 0,
              activeTasksCount: wl.metrics?.activeTasksCount ?? 0,
              avgUtilization: wl.metrics?.averageUtilization ?? wl.metrics?.avgUtilization ?? 0,
            };
          })
        );
      } else if (type === 'projects') {
        const res: any = await api.get('/projects', { swr: true });
        setKpiModalItems(res?.success ? res.data || [] : []);
      }
    } catch (err) {
      console.error('Failed to load KPI details:', err);
      setKpiModalItems([]);
    } finally {
      setKpiModalLoading(false);
    }
  };

  const openAuditModal = async () => {
    setShowAuditModal(true);
    setIsLoadingAudit(true);
    try {
      const res: any = await api.get('/audit-logs', { noCache: true });
      if (res.success) setAuditLogs(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingAudit(false);
    }
  };

  const openProjectModal = async () => {
    setShowProjectModal(true);
    if (managersList.length === 0) {
      try {
        const res: any = await api.get('/users');
        if (res.success) {
          const list = res.data || [];
          setManagersList(list);
          const defaultMgr = list.find((u: any) => ['admin', 'manager'].includes(u.role)) || list[0];
          const defaultDept = stats?.departmentBreakdown?.[0]?.departmentId || '';
          setProjectForm((prev) => ({
            ...prev,
            managerId: prev.managerId || defaultMgr?._id || '',
            departmentId: prev.departmentId || defaultDept,
          }));
        }
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectForm.title || !projectForm.key || !projectForm.departmentId || !projectForm.managerId) return;
    setIsSubmittingProject(true);
    try {
      const res: any = await api.post('/projects', {
        ...projectForm,
        key: projectForm.key.toUpperCase(),
        estimatedHours: Number(projectForm.estimatedHours) || 0,
        status: 'active',
      });
      if (res.success) {
        setShowProjectModal(false);
        setProjectForm((prev) => ({ ...prev, title: '', key: '' }));
        setCreatedBanner(`Created project "${res.data?.title}" (${res.data?.key}).`);
        setTimeout(() => setCreatedBanner(null), 5000);
        fetchDashboard();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to create project');
    } finally {
      setIsSubmittingProject(false);
    }
  };

  const overview = stats?.overview || {};
  const depts = stats?.departmentBreakdown || [];
  const recentTasks = stats?.recentTasks || [];

  // Enrich department breakdown with real branch/centre and utilization data
  const enrichedDepartments = useMemo(() => {
    const utilMap = new Map<string, any>();
    utilizationData.forEach((u) => utilMap.set(u.departmentId, u));

    const metaMap = new Map<string, any>();
    departmentsMeta.forEach((dm) => metaMap.set(dm._id, dm));

    return depts.map((d: any) => {
      const idStr = String(d.departmentId);
      const util = utilMap.get(idStr);
      const meta = metaMap.get(idStr);
      const centreObj = meta?.centreId;
      return {
        ...d,
        departmentId: idStr,
        centreId: centreObj?._id || (typeof centreObj === 'string' ? centreObj : ''),
        centreName: centreObj?.name || 'All Centres',
        averageUtilization: util?.averageUtilization ?? 0,
        overloadedCount: util?.overloadedCount ?? 0,
      };
    });
  }, [depts, utilizationData, departmentsMeta]);

  const filteredDepartments = useMemo(() => {
    return enrichedDepartments.filter((d: any) => {
      const matchBranch = branchFilter === 'all' || d.centreId === branchFilter;
      const matchSearch =
        !deptSearch.trim() ||
        d.name.toLowerCase().includes(deptSearch.toLowerCase()) ||
        d.centreName.toLowerCase().includes(deptSearch.toLowerCase());
      return matchBranch && matchSearch;
    });
  }, [enrichedDepartments, branchFilter, deptSearch]);

  // Task completion trend chart series from real backend aggregation
  const trendChartData = useMemo(() => {
    const byMonth = new Map<string, { period: string; sortKey: number; completed: number; active: number }>();
    trendsRaw.forEach((row: any) => {
      const year = row._id?.year;
      const month = row._id?.month;
      if (!year || !month) return;
      const key = `${year}-${month}`;
      if (!byMonth.has(key)) {
        byMonth.set(key, {
          period: `${MONTH_NAMES[month - 1]} ${String(year).slice(-2)}`,
          sortKey: year * 100 + month,
          completed: 0,
          active: 0,
        });
      }
      const bucket = byMonth.get(key)!;
      if (row._id?.status === 'completed') bucket.completed += row.count;
      else bucket.active += row.count;
    });
    return Array.from(byMonth.values())
      .sort((a, b) => a.sortKey - b.sortKey)
      .slice(-6);
  }, [trendsRaw]);

  // Filtered recent tasks with pagination
  const filteredTasks = useMemo(() => {
    return recentTasks.filter((t: any) => {
      const q = taskSearch.trim().toLowerCase();
      const matchSearch =
        !q ||
        t.key?.toLowerCase().includes(q) ||
        t.title?.toLowerCase().includes(q) ||
        (t.assignee && `${t.assignee.firstName} ${t.assignee.lastName}`.toLowerCase().includes(q));
      const matchStatus = taskStatusFilter === 'all' || t.status === taskStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [recentTasks, taskSearch, taskStatusFilter]);

  const totalTaskPages = Math.max(1, Math.ceil(filteredTasks.length / TASKS_PER_PAGE));
  const paginatedTasks = filteredTasks.slice((taskPage - 1) * TASKS_PER_PAGE, taskPage * TASKS_PER_PAGE);

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#2563EB] border-t-transparent" />
      </div>
    );
  }

  const totalTasks = overview.totalTasks || 0;
  const completedTasks = overview.completedTasks || 0;
  const activeTasks = overview.activeTasks || 0;
  const overdueTasks = overview.overdueTasks || 0;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  const activeShare = totalTasks > 0 ? Math.round((activeTasks / totalTasks) * 100) : 0;
  const overdueShare = activeTasks > 0 ? Math.round((overdueTasks / activeTasks) * 100) : 0;

  const kpiCards = [
    { label: 'Employees', value: overview.totalEmployees || 0, sub: 'Active staff', icon: Users, tone: 'text-[#172033]', detailType: 'employees' as const },
    { label: 'Centres', value: overview.totalCentres || 0, sub: 'Branch offices', icon: MapPin, tone: 'text-[#172033]', detailType: 'centres' as const },
    { label: 'Departments', value: overview.totalDepartments || 0, sub: 'Business units', icon: Building2, tone: 'text-[#172033]', detailType: 'departments' as const },
    { label: 'Teams', value: overview.totalTeams || 0, sub: 'Delivery squads', icon: Layers, tone: 'text-[#172033]', detailType: 'teams' as const },
    { label: 'Projects', value: overview.totalProjects || 0, sub: 'Active workspaces', icon: FolderGit2, tone: 'text-[#172033]', detailType: 'projects' as const },
    { label: 'Total Tasks', value: totalTasks, sub: `${completionRate}% completed`, icon: CheckSquare, tone: 'text-[#172033]', detailType: 'total_tasks' as const },
    { label: 'Active Tasks', value: activeTasks, sub: `${activeShare}% of total`, icon: Activity, tone: 'text-[#2563EB]', detailType: 'active_tasks' as const },
    { label: 'Overdue Tasks', value: overdueTasks, sub: `${overdueShare}% of active`, icon: AlertTriangle, tone: overdueTasks > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]', detailType: 'overdue_tasks' as const },
  ];

  const getUtilBarColor = (pct: number) => {
    if (pct > 100) return 'bg-[#DC2626]';
    if (pct >= 90) return 'bg-[#D97706]';
    if (pct >= 70) return 'bg-[#2563EB]';
    return 'bg-[#16A34A]';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">
            Administration Overview
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5 truncate">
            Organization workforce telemetry, branch departments, capacity utilization, and task progress
          </p>
        </div>

        <div className="flex flex-nowrap items-center gap-2 shrink-0 overflow-x-auto max-w-full pb-0.5 lg:pb-0">
          <Button
            href="/dashboard/organization"
            size="sm"
            variant="sky"
            className="gap-1.5 h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <Building2 className="h-3.5 w-3.5 shrink-0" />
            <span>Branches &amp; Directory</span>
          </Button>
          <Button
            size="sm"
            variant="amber"
            onClick={openAuditModal}
            className="gap-1.5 h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            <span>Audit Trail</span>
          </Button>
          <Button
            size="sm"
            variant="teal"
            onClick={openProjectModal}
            className="gap-1.5 h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" />
            <span>New Project</span>
          </Button>
          {isRealAdmin ? (
            <Button
              size="sm"
              variant="leaf"
              onClick={() => setShowCreateUser(true)}
              className="gap-1.5 h-8 px-2.5 text-xs whitespace-nowrap shrink-0"
            >
              <UserPlus className="h-3.5 w-3.5 shrink-0" />
              <span>Create Profile</span>
            </Button>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium bg-amber-50 border border-amber-200 text-[#D97706] rounded-md whitespace-nowrap shrink-0"
              title="Only Administrators can create user profiles"
            >
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
              Admin Only
            </span>
          )}
        </div>
      </div>

      {createdBanner && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-[#16A34A] rounded-md text-[13px] font-medium ws-fade-rise">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{createdBanner}</span>
        </div>
      )}

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {kpiCards.map((kpi, idx) => {
          const Icon = kpi.icon;
          const isModalOpen = kpiModalType === kpi.detailType;
          return (
            <Card
              key={kpi.label}
              onClick={() => openKpiModal(kpi.detailType)}
              className={`p-3.5 ws-interactive-card ws-fade-rise ws-stagger-${idx + 1} cursor-pointer hover:border-[#2563EB]/60 ${
                isModalOpen ? 'border-[#2563EB] bg-[#EFF6FF]/40' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-medium text-[#64748B] truncate">{kpi.label}</span>
                <Icon className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" />
              </div>
              <AnimatedNumber
                value={kpi.value}
                className={`text-[22px] font-semibold mt-1.5 block tabular-nums leading-tight ${kpi.tone}`}
              />
              <span className="text-[11px] text-[#94A3B8] mt-1 block truncate">
                {`${kpi.sub} • View`}
              </span>
            </Card>
          );
        })}
      </div>

      {/* Analytics Row: Department Utilization & Task Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2 min-w-0">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
            <div>
              <CardTitle className="text-[15px] font-semibold text-[#172033]">
                Department Capacity &amp; Task Load
              </CardTitle>
              <p className="text-xs text-[#64748B] mt-0.5">
                Weekly workforce utilization (%) vs active tasks per department
              </p>
            </div>
            <Link
              href="/dashboard/reports"
              className="text-xs font-medium text-[#2563EB] hover:underline flex items-center gap-1 shrink-0"
            >
              Full Reports <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 h-[260px]">
            {enrichedDepartments.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#94A3B8]">
                No department metrics available.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={enrichedDepartments} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '6px',
                      border: '1px solid #E2E8F0',
                      boxShadow: '0 4px 12px rgba(23,36,58,0.08)',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                  <Bar dataKey="averageUtilization" name="Avg Utilization %" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="activeTasks" name="Active Tasks" fill="#17243A" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
            <div>
              <CardTitle className="text-[15px] font-semibold text-[#172033]">
                Task Completion Trend
              </CardTitle>
              <p className="text-xs text-[#64748B] mt-0.5">
                Completed vs active tasks across periods
              </p>
            </div>
            <Badge variant={overdueTasks > 0 ? 'danger' : 'success'}>
              {overdueTasks} overdue
            </Badge>
          </CardHeader>
          <CardContent className="p-4 sm:p-5 space-y-4">
            <div className="h-[180px]">
              {trendChartData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-[#94A3B8]">
                  No historical trend records yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={{ stroke: '#E2E8F0' }} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '6px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Line type="monotone" dataKey="completed" name="Completed" stroke="#16A34A" strokeWidth={2} dot={{ r: 3 }} />
                    <Line type="monotone" dataKey="active" name="Active" stroke="#2563EB" strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0] text-xs">
              <Link
                href="/dashboard/timesheets"
                className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#F5F7FA] hover:bg-slate-200/60 transition-colors"
              >
                <span className="text-[#64748B]">Timesheets</span>
                <span className="font-semibold text-[#172033] tabular-nums">{overview.pendingTimesheets || 0} pending</span>
              </Link>
              <Link
                href="/dashboard/leaves"
                className="flex items-center justify-between px-2.5 py-1.5 rounded-md bg-[#F5F7FA] hover:bg-slate-200/60 transition-colors"
              >
                <span className="text-[#64748B]">Leaves</span>
                <span className="font-semibold text-[#172033] tabular-nums">{overview.pendingLeaves || 0} pending</span>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Department Workload Distribution */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <CardTitle className="text-[15px] font-semibold text-[#172033]">
              Department Workload Distribution
            </CardTitle>
            <p className="text-xs text-[#64748B] mt-0.5">
              Headcount, task load, and weekly capacity utilization by department and branch
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={deptSearch}
                onChange={(e) => setDeptSearch(e.target.value)}
                placeholder="Filter departments..."
                className="h-8 rounded-md border border-[#E2E8F0] bg-white pl-8 pr-2.5 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
              />
            </div>

            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
              aria-label="Filter by branch"
            >
              <option value="all">All Branches</option>
              {centres.map((c: any) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>

            <Link
              href="/dashboard/workload"
              className="text-xs text-[#2563EB] hover:underline font-medium flex items-center gap-1 ml-1"
            >
              Heatmap <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="bg-[#F5F7FA] border-b border-[#E2E8F0] text-[#64748B] text-xs font-medium">
                <th className="px-5 py-2.5">Department</th>
                <th className="px-4 py-2.5">Branch</th>
                <th className="px-4 py-2.5 text-right">Workforce</th>
                <th className="px-4 py-2.5 text-right">Total Tasks</th>
                <th className="px-4 py-2.5 text-right">Active Workload</th>
                <th className="px-4 py-2.5 min-w-[160px]">Utilization</th>
                <th className="px-5 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filteredDepartments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#94A3B8]">
                    No departments match the current filter.
                  </td>
                </tr>
              ) : (
                filteredDepartments.map((d: any) => (
                  <tr key={d.departmentId} className="hover:bg-[#F5F7FA]/70 transition-colors">
                    <td className="px-5 py-3 font-medium text-[#172033]">{d.name}</td>
                    <td className="px-4 py-3 text-xs text-[#64748B]">{d.centreName}</td>
                    <td className="px-4 py-3 text-right text-[#172033] tabular-nums">{d.memberCount}</td>
                    <td className="px-4 py-3 text-right text-[#64748B] tabular-nums">{d.totalTasks}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#F5F7FA] border border-[#E2E8F0] text-xs font-medium text-[#172033]">
                        {d.activeTasks} active
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${getUtilBarColor(d.averageUtilization)}`}
                            style={{ width: `${Math.min(100, d.averageUtilization)}%` }}
                          />
                        </div>
                        <span className="text-xs font-medium text-[#172033] tabular-nums w-11 text-right">
                          {d.averageUtilization}%
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        href={`/dashboard/tasks?department=${d.departmentId}`}
                        className="text-xs text-[#2563EB] hover:underline font-medium"
                      >
                        Inspect Tasks
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Recent Tasks Full Structured Table */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
          <div>
            <CardTitle className="text-[15px] font-semibold text-[#172033]">Recent Tasks</CardTitle>
            <p className="text-xs text-[#64748B] mt-0.5">
              Latest task execution status, stage progress, and due schedules
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={taskSearch}
                onChange={(e) => {
                  setTaskSearch(e.target.value);
                  setTaskPage(1);
                }}
                placeholder="Search key, title, assignee..."
                className="h-8 rounded-md border border-[#E2E8F0] bg-white pl-8 pr-2.5 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
              />
            </div>

            <select
              value={taskStatusFilter}
              onChange={(e) => {
                setTaskStatusFilter(e.target.value);
                setTaskPage(1);
              }}
              className="h-8 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
              aria-label="Filter recent tasks by status"
            >
              <option value="all">All Statuses</option>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="under_review">Under Review</option>
              <option value="blocked">Blocked</option>
              <option value="completed">Completed</option>
            </select>

            <Link
              href="/dashboard/tasks"
              className="text-xs text-[#2563EB] hover:underline font-medium flex items-center gap-1 ml-1"
            >
              Task Board <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </CardHeader>

        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="bg-[#F5F7FA] border-b border-[#E2E8F0] text-[#64748B] text-xs font-medium">
                <th className="px-5 py-2.5 w-24">Task ID</th>
                <th className="px-4 py-2.5">Task Title</th>
                <th className="px-4 py-2.5">Assigned Employee</th>
                <th className="px-4 py-2.5">Priority</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 w-36">Progress</th>
                <th className="px-4 py-2.5 text-right w-28">Due Date</th>
                <th className="px-5 py-2.5 text-right w-24">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {paginatedTasks.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-xs text-[#94A3B8]">
                    No tasks match your filters.
                  </td>
                </tr>
              ) : (
                paginatedTasks.map((t: any) => {
                  const progress = t.progress ?? (t.status === 'completed' ? 100 : t.status === 'under_review' ? 80 : 25);
                  const isOverdue = t.status !== 'completed' && t.dueDate && new Date(t.dueDate) < new Date();
                  return (
                    <tr key={t._id} className="hover:bg-[#F5F7FA]/70 transition-colors">
                      <td className="px-5 py-3 font-mono text-xs font-semibold text-[#2563EB] whitespace-nowrap">
                        <Link href={`/dashboard/tasks/${t._id}`} className="hover:underline">
                          {t.key}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#172033]">
                        <Link
                          href={`/dashboard/tasks/${t._id}`}
                          className="hover:text-[#2563EB] transition-colors inline-flex items-center gap-1.5 group"
                          title={t.title}
                        >
                          <span>{t.title}</span>
                          <ExternalLink className="h-3 w-3 text-[#94A3B8] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                        </Link>
                        {t.description && (
                          <p className="text-[11px] font-normal text-[#64748B] line-clamp-1 mt-0.5 max-w-md" title={t.description}>
                            {t.description}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#64748B] whitespace-nowrap">
                        {t.assignee ? `${t.assignee.firstName} ${t.assignee.lastName}` : 'Unassigned'}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge
                          variant={
                            t.priority === 'critical'
                              ? 'danger'
                              : t.priority === 'high'
                              ? 'warning'
                              : 'outline'
                          }
                          className="capitalize"
                        >
                          {t.priority}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge
                          variant={
                            t.status === 'completed'
                              ? 'success'
                              : t.status === 'blocked'
                              ? 'danger'
                              : t.status === 'under_review'
                              ? 'warning'
                              : 'accent'
                          }
                          className="capitalize"
                        >
                          {t.status?.replace('_', ' ')}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                progress === 100 ? 'bg-[#16A34A]' : progress >= 60 ? 'bg-[#2563EB]' : 'bg-[#D97706]'
                              }`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className="text-xs font-medium text-[#172033] tabular-nums w-9 text-right">
                            {progress}%
                          </span>
                        </div>
                      </td>
                      <td
                        className={`px-4 py-3 text-right text-xs tabular-nums whitespace-nowrap ${
                          isOverdue ? 'text-[#DC2626] font-semibold' : 'text-[#64748B]'
                        }`}
                      >
                        {t.dueDate
                          ? new Date(t.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
                          : '—'}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingTask(t)}
                            title={`Edit ${t.key}`}
                            className="p-1.5 rounded-md text-[#64748B] hover:text-[#2563EB] hover:bg-blue-50 transition-colors cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingTask(t)}
                            title={`Delete ${t.key}`}
                            className="p-1.5 rounded-md text-[#64748B] hover:text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardContent>

        {filteredTasks.length > TASKS_PER_PAGE && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-[#E2E8F0] bg-[#F5F7FA]/60 text-xs text-[#64748B]">
            <span>
              Showing {(taskPage - 1) * TASKS_PER_PAGE + 1}–{Math.min(taskPage * TASKS_PER_PAGE, filteredTasks.length)} of{' '}
              {filteredTasks.length}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="outline"
                disabled={taskPage <= 1}
                onClick={() => setTaskPage((p) => p - 1)}
                className="h-7 px-2"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <span className="px-2 tabular-nums">
                {taskPage} / {totalTaskPages}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={taskPage >= totalTaskPages}
                onClick={() => setTaskPage((p) => p + 1)}
                className="h-7 px-2"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <TeamHierarchyTree />

      <CompanyNewsCard limit={6} />

      <CreateUserModal
        open={showCreateUser}
        onOpenChange={setShowCreateUser}
        onUserCreated={(created) => {
          setCreatedBanner(
            `Created ${created.role} profile for ${created.firstName} ${created.lastName}. Credentials emailed to ${created.credentialsEmailTo || created.email}; strong password setup required on first sign-in.`
          );
          setTimeout(() => setCreatedBanner(null), 7000);
          fetchDashboard();
        }}
      />

      {/* Audit Trail Modal */}
      <Dialog open={showAuditModal} onOpenChange={setShowAuditModal}>
        <DialogHeader>
          <DialogTitle>System Audit Trail &amp; Activity Logs</DialogTitle>
          <DialogDescription>
            Recorded governance, authentication, task assignment, and approval actions across WorkSphere.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[420px] overflow-y-auto border border-[#E2E8F0] rounded-md my-3">
          {isLoadingAudit ? (
            <div className="p-8 text-center text-xs text-[#64748B]">Loading audit logs...</div>
          ) : auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#94A3B8]">No audit log records yet.</div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#F5F7FA] border-b border-[#E2E8F0] text-[#64748B] font-medium">
                  <th className="px-3 py-2">Timestamp</th>
                  <th className="px-3 py-2">Actor</th>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {auditLogs.map((log: any) => (
                  <tr key={log._id} className="hover:bg-[#F5F7FA]/70">
                    <td className="px-3 py-2 text-[#64748B] tabular-nums whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td className="px-3 py-2 font-medium text-[#172033]">
                      {log.userId ? `${log.userId.firstName} ${log.userId.lastName}` : 'System'}
                    </td>
                    <td className="px-3 py-2">
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#F5F7FA] border border-[#E2E8F0] text-[#172033]">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[#64748B] capitalize">{log.entity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setShowAuditModal(false)}>
            Close
          </Button>
        </DialogFooter>
      </Dialog>

      {/* New Project Modal */}
      <Dialog open={showProjectModal} onOpenChange={setShowProjectModal}>
        <DialogHeader>
          <DialogTitle>Create New Project</DialogTitle>
          <DialogDescription>
            Launch a tracked project workspace with target dates and estimated hours budget.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreateProject} className="space-y-3 py-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="font-medium text-[#172033] block mb-1">Project Title *</label>
              <Input
                value={projectForm.title}
                onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })}
                placeholder="e.g. Zero-Trust SSO Upgrade"
                required
              />
            </div>
            <div>
              <label className="font-medium text-[#172033] block mb-1">Key *</label>
              <Input
                value={projectForm.key}
                onChange={(e) => setProjectForm({ ...projectForm, key: e.target.value })}
                placeholder="SSO"
                maxLength={10}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-medium text-[#172033] block mb-1">Department *</label>
              <select
                value={projectForm.departmentId}
                onChange={(e) => setProjectForm({ ...projectForm, departmentId: e.target.value })}
                className="w-full h-9 rounded-md border border-[#E2E8F0] px-3 text-[13px] bg-white text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
                required
              >
                <option value="" disabled>
                  Select department...
                </option>
                {depts.map((d: any) => (
                  <option key={d.departmentId} value={d.departmentId}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-medium text-[#172033] block mb-1">Project Manager *</label>
              <select
                value={projectForm.managerId}
                onChange={(e) => setProjectForm({ ...projectForm, managerId: e.target.value })}
                className="w-full h-9 rounded-md border border-[#E2E8F0] px-3 text-[13px] bg-white text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
                required
              >
                <option value="" disabled>
                  Select manager...
                </option>
                {managersList.map((u: any) => (
                  <option key={u._id} value={u._id}>
                    {u.firstName} {u.lastName} ({u.role})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-medium text-[#172033] block mb-1">Est. Hours</label>
              <Input
                type="number"
                min={0}
                value={projectForm.estimatedHours}
                onChange={(e) => setProjectForm({ ...projectForm, estimatedHours: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="font-medium text-[#172033] block mb-1">Start Date *</label>
              <Input
                type="date"
                value={projectForm.startDate}
                onChange={(e) => setProjectForm({ ...projectForm, startDate: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="font-medium text-[#172033] block mb-1">Target End *</label>
              <Input
                type="date"
                value={projectForm.targetEndDate}
                onChange={(e) => setProjectForm({ ...projectForm, targetEndDate: e.target.value })}
                required
              />
            </div>
          </div>
          <DialogFooter className="pt-3">
            <Button type="button" variant="outline" onClick={() => setShowProjectModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="default" isLoading={isSubmittingProject}>
              Create Project
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* Interactive KPI Detail Inspection Modal */}
      <Dialog
        open={Boolean(kpiModalType)}
        onOpenChange={(open) => !open && setKpiModalType(null)}
        maxWidthClassName="max-w-4xl"
      >
        <DialogHeader>
          <DialogTitle className="capitalize">
            {kpiModalType === 'employees' && `Organization Staff (${kpiModalItems.length})`}
            {kpiModalType === 'centres' && `Branch Centres (${kpiModalItems.length})`}
            {kpiModalType === 'departments' && `Business Departments (${kpiModalItems.length})`}
            {kpiModalType === 'teams' && `Delivery Teams & Squads (${kpiModalItems.length})`}
            {kpiModalType === 'projects' && `Active Project Workspaces (${kpiModalItems.length})`}
            {kpiModalType === 'total_tasks' && `All Organization Tasks (${kpiModalItems.length})`}
            {kpiModalType === 'active_tasks' && `Active Tasks In Execution (${kpiModalItems.length})`}
            {kpiModalType === 'overdue_tasks' && `Overdue Tasks Requiring Attention (${kpiModalItems.length})`}
          </DialogTitle>
          <DialogDescription>
            {kpiModalType === 'employees' && 'All active employees, Team Leads, Managers, and Administrators across WorkSphere.'}
            {kpiModalType === 'centres' && 'Active regional centres, assigned Branch Managers, staff counts, and utilization.'}
            {kpiModalType === 'departments' && 'Business units, department heads, branch locations, and active task load.'}
            {kpiModalType === 'teams' && 'Execution squads, assigned Team Leads, departments, and squad workload.'}
            {kpiModalType === 'projects' && 'Project workspaces, owning managers, departments, and task completion progress.'}
            {kpiModalType === 'total_tasks' && 'Complete list of tracked tasks across all centres, projects, and execution stages.'}
            {kpiModalType === 'active_tasks' && 'Tasks currently in To Do, In Progress, Under Review, or Blocked status.'}
            {kpiModalType === 'overdue_tasks' && 'Incomplete tasks past their due date across teams and branches.'}
          </DialogDescription>
        </DialogHeader>

        <div className="py-3 space-y-3">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              value={kpiModalSearch}
              onChange={(e) => setKpiModalSearch(e.target.value)}
              placeholder={`Search ${kpiModalType || 'records'}...`}
              className="pl-8 h-9 text-xs"
            />
          </div>

          <div className="max-h-[55vh] overflow-y-auto border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0] bg-white">
            {kpiModalLoading ? (
              <div className="p-8 text-center text-xs text-[#64748B]">Loading details...</div>
            ) : (() => {
              const q = kpiModalSearch.trim().toLowerCase();
              const filtered = kpiModalItems.filter((item) => {
                if (!q) return true;
                return JSON.stringify(item).toLowerCase().includes(q);
              });
              if (filtered.length === 0) {
                return (
                  <div className="p-8 text-center text-xs text-[#64748B]">
                    No matching records found.
                  </div>
                );
              }

              if (kpiModalType === 'employees') {
                return filtered.map((u: any) => (
                  <div key={u._id} className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-[#F8FAFC] text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar src={u.avatar} name={`${u.firstName} ${u.lastName}`} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-[#172033]">
                            {u.firstName} {u.lastName}
                          </span>
                          <Badge variant={u.role === 'admin' ? 'default' : u.role === 'manager' ? 'secondary' : 'outline'} className="text-[10px] capitalize">
                            {u.role}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-[#64748B] truncate">
                          {u.title || 'Member'} &bull; {u.email}
                        </p>
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-[#64748B]">
                      <span className="font-medium text-[#172033] block">{u.departmentId?.name || 'General'}</span>
                      <span>{u.centreId?.name || 'Headquarters'}</span>
                    </div>
                  </div>
                ));
              }

              if (kpiModalType === 'centres') {
                return filtered.map((c: any) => (
                  <div key={c._id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#172033] text-[13px]">{c.name}</span>
                        {c.code && <Badge variant="outline" className="text-[10px]">{c.code}</Badge>}
                      </div>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {c.city ? `${c.city}, ${c.country}` : c.location} &bull;{' '}
                        {c.headId?.firstName ? (
                          <span className="font-medium text-[#2563EB]">
                            Manager: {c.headId.firstName} {c.headId.lastName}
                          </span>
                        ) : (
                          'Branch Manager unassigned'
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-[11px] tabular-nums">
                      <div className="text-right">
                        <span className="text-[#64748B] block">Staff</span>
                        <span className="font-semibold text-[#172033]">{c.totalEmployees || 0}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[#64748B] block">Active Tasks</span>
                        <span className="font-semibold text-[#2563EB]">{c.totalActiveTasks || 0}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[#64748B] block">Avg Util</span>
                        <span className="font-semibold text-[#172033]">{c.avgUtilization || 0}%</span>
                      </div>
                    </div>
                  </div>
                ));
              }

              if (kpiModalType === 'departments') {
                return filtered.map((d: any) => (
                  <div key={d._id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] text-xs">
                    <div>
                      <span className="font-semibold text-[#172033] text-[13px] block">{d.name}</span>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {d.centreId?.name || 'WorkSphere'} &bull;{' '}
                        {d.managerId?.firstName
                          ? `Head: ${d.managerId.firstName} ${d.managerId.lastName}`
                          : 'Department Head unassigned'}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-[11px] tabular-nums">
                      <div className="text-right">
                        <span className="text-[#64748B] block">Staff</span>
                        <span className="font-semibold text-[#172033]">{d.memberCount || 0}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[#64748B] block">Active / Total</span>
                        <span className="font-semibold text-[#2563EB]">
                          {d.activeTasks || 0} / {d.totalTasks || 0}
                        </span>
                      </div>
                    </div>
                  </div>
                ));
              }

              if (kpiModalType === 'teams') {
                return filtered.map((t: any) => (
                  <div key={t._id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-[#172033] text-[13px] block">{t.name}</span>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {t.departmentId?.name || 'Engineering'} &bull;{' '}
                        {t.leadId?.firstName
                          ? `Team Lead: ${t.leadId.firstName} ${t.leadId.lastName}`
                          : 'Lead unassigned'}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-[11px] tabular-nums">
                      <div className="text-right">
                        <span className="text-[#64748B] block">Members</span>
                        <span className="font-semibold text-[#172033]">{t.membersCount || 0}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[#64748B] block">Active Tasks</span>
                        <span className="font-semibold text-[#2563EB]">{t.activeTasksCount || 0}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[#64748B] block">Util %</span>
                        <span className="font-semibold text-[#172033]">{t.avgUtilization || 0}%</span>
                      </div>
                    </div>
                  </div>
                ));
              }

              if (kpiModalType === 'total_tasks' || kpiModalType === 'active_tasks' || kpiModalType === 'overdue_tasks') {
                return filtered.map((t: any) => {
                  const progress = t.progress ?? (t.status === 'completed' ? 100 : t.status === 'under_review' ? 80 : 25);
                  const isOverdue = t.status !== 'completed' && t.dueDate && new Date(t.dueDate) < new Date();
                  return (
                    <Link
                      key={t._id}
                      href={`/dashboard/tasks/${t._id}`}
                      onClick={() => setKpiModalType(null)}
                      className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] text-xs transition-colors block"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#2563EB]">
                            {t.key}
                          </span>
                          <span className="font-semibold text-[#172033] text-[13px] truncate">{t.title}</span>
                          <Badge
                            variant={t.priority === 'critical' ? 'danger' : t.priority === 'high' ? 'warning' : 'outline'}
                            className="text-[10px] capitalize"
                          >
                            {t.priority}
                          </Badge>
                          <Badge
                            variant={
                              t.status === 'completed'
                                ? 'success'
                                : t.status === 'blocked'
                                ? 'danger'
                                : t.status === 'under_review'
                                ? 'warning'
                                : 'accent'
                            }
                            className="text-[10px] capitalize"
                          >
                            {t.status?.replace('_', ' ')}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          {t.project?.title || 'Project'} &bull;{' '}
                          {t.assignee ? `${t.assignee.firstName} ${t.assignee.lastName}` : 'Unassigned'}
                          {t.department?.name ? ` · ${t.department.name}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-4 text-[11px] tabular-nums shrink-0">
                        <div className="text-right">
                          <span className="text-[#64748B] block">Due Date</span>
                          <span className={isOverdue ? 'font-semibold text-[#DC2626]' : 'font-medium text-[#172033]'}>
                            {t.dueDate ? new Date(t.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '—'}
                          </span>
                        </div>
                        <div className="w-20">
                          <div className="flex justify-between text-[10px] font-semibold text-[#172033] mb-0.5">
                            <span>Progress</span>
                            <span>{progress}%</span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                progress === 100 ? 'bg-[#16A34A]' : progress >= 60 ? 'bg-[#2563EB]' : 'bg-[#D97706]'
                              }`}
                              style={{ width: `${Math.min(100, progress)}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </Link>
                  );
                });
              }

              // projects
              return filtered.map((p: any) => (
                <div key={p._id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#F8FAFC] text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#172033]">
                        {p.key}
                      </span>
                      <span className="font-semibold text-[#172033] text-[13px]">{p.title}</span>
                      <Badge variant="outline" className="text-[10px] capitalize">{p.status}</Badge>
                    </div>
                    <p className="text-[11px] text-[#64748B] mt-0.5">
                      {p.departmentId?.name || 'Operations'}
                      {p.teamId?.name ? ` · ${p.teamId.name}` : ''}
                      {p.managerId?.firstName ? ` · Manager: ${p.managerId.firstName} ${p.managerId.lastName}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] tabular-nums shrink-0">
                    <div className="text-right">
                      <span className="text-[#64748B] block">Tasks</span>
                      <span className="font-semibold text-[#172033]">
                        {p.completedTasks || 0}/{p.totalTasks || 0}
                      </span>
                    </div>
                    <div className="w-20">
                      <div className="flex justify-between text-[10px] font-semibold text-[#172033] mb-0.5">
                        <span>Progress</span>
                        <span>{p.progressPercent || 0}%</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#2563EB]"
                          style={{ width: `${Math.min(100, p.progressPercent || 0)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ));
            })()}
          </div>
        </div>

        <DialogFooter className="pt-2">
          {kpiModalType === 'centres' && (
            <Button variant="outline" size="sm" href="/dashboard/organization">
              Open Branches &amp; Organization
            </Button>
          )}
          {(kpiModalType === 'projects' ||
            kpiModalType === 'total_tasks' ||
            kpiModalType === 'active_tasks' ||
            kpiModalType === 'overdue_tasks') && (
            <Button variant="outline" size="sm" href="/dashboard/tasks">
              Open Task Board
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => setKpiModalType(null)}>
            Close
          </Button>
        </DialogFooter>
      </Dialog>
      <EditTaskModal
        task={editingTask}
        open={!!editingTask}
        onOpenChange={(open) => !open && setEditingTask(null)}
        onTaskUpdated={() => {
          setCreatedBanner('Task updated successfully.');
          setTimeout(() => setCreatedBanner(null), 4000);
          fetchDashboard(true);
        }}
      />

      <DeleteTaskDialog
        task={deletingTask}
        open={!!deletingTask}
        onOpenChange={(open) => !open && setDeletingTask(null)}
        onTaskDeleted={() => {
          setCreatedBanner('Task deleted permanently.');
          setTimeout(() => setCreatedBanner(null), 4000);
          fetchDashboard(true);
        }}
      />
    </div>
  );
}
