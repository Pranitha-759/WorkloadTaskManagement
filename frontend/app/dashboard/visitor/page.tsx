'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  ShieldAlert,
  ShieldCheck,
  Users,
  Building2,
  CheckSquare,
  Activity,
  Sliders,
  Clock,
  Calendar,
  BarChart3,
  Briefcase,
  Lock,
  CheckCircle2,
  ArrowUpRight,
  Layers,
} from 'lucide-react';
import { api } from '../../../services/api';
import { useAuthStore } from '../../../store/useAuthStore';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { AnimatedNumber } from '../../../components/ui/AnimatedNumber';
import { EVALUATOR_ROLE_CARDS, ReviewerDemoButton, enterEvaluatorRole } from '../../../components/auth/ReviewerDemoButton';

type ShowcaseRoleKey = 'admin' | 'manager' | 'lead' | 'employee';

interface RoleShowcaseSpec {
  key: ShowcaseRoleKey;
  title: string;
  subtitle: string;
  summary: string;
  inspectableCapabilities: string[];
  protectedAdminActions: string[];
  primaryRoute: string;
  primaryCta: string;
}

const ROLE_SHOWCASE_SPECS: RoleShowcaseSpec[] = [
  {
    key: 'admin',
    title: 'Administrator Role',
    subtitle: 'Enterprise governance, branch structure & workforce directory',
    summary:
      'Oversees multi-centre operations, creates corporate departments and teams, provisions employee profiles, and monitors audit-logged organizational KPIs.',
    inspectableCapabilities: [
      'Org-wide employee, delivery centre, department, and project telemetry',
      'Adding regional branches, departments, teams, and inspecting utilization',
      'Full cross-project deliverable tracking & executive CSV analytics',
    ],
    protectedAdminActions: [
      'Create Profile (provisioning new user accounts & login credentials is Admin-only)',
    ],
    primaryRoute: '/dashboard/admin',
    primaryCta: 'Open Admin Operations View',
  },
  {
    key: 'manager',
    title: 'Operations Manager Role',
    subtitle: 'Capacity planning, bottleneck detection & approval workflows',
    summary:
      'Monitors team utilization balance across branches, identifies overloaded engineers, approves submitted timesheets and leave applications, and initiates workload rebalancing.',
    inspectableCapabilities: [
      'Live capacity heatmap & individual member utilization percentages',
      'Approving/rejecting leave requests & timesheet submissions across teams',
      'AI-assisted workload imbalance analysis & rebalance execution',
    ],
    protectedAdminActions: [
      'Create Profile (restricted exclusively to Administrators)',
    ],
    primaryRoute: '/dashboard/workload',
    primaryCta: 'Open Workload Heatmap',
  },
  {
    key: 'lead',
    title: 'Team Lead Role',
    subtitle: 'Sprint execution, task breakdown & 4-factor smart assignment',
    summary:
      'Runs daily sprint workflows across To Do, In Progress, Review, and Blocked lanes while using the explainable 4-factor Smart Assignment scorer to match tasks to skills and capacity.',
    inspectableCapabilities: [
      '4-view Task Workspace (Grid, By Member Swimlanes, Board, Table)',
      'Explainable Smart Assignment candidate scoring, confirmation & override',
      'Creating tasks, updating workflow stages, and posting comments',
    ],
    protectedAdminActions: [
      'Create Profile (restricted exclusively to Administrators)',
    ],
    primaryRoute: '/dashboard/smart-assign',
    primaryCta: 'Open Smart Task Assignment',
  },
  {
    key: 'employee',
    title: 'Employee Role',
    subtitle: 'Personal task deliverables, timesheet logging & leave planning',
    summary:
      'Gives individual contributors a clear daily queue of assigned tasks, priority milestones, effort tracking through timesheets, and self-service leave scheduling.',
    inspectableCapabilities: [
      'Task prioritization, estimated vs actual hours, and status updates',
      'Logging daily timesheet entries & reviewing billing effort records',
      'Submitting leave applications synced with weekly capacity',
    ],
    protectedAdminActions: [
      'Create Profile (restricted exclusively to Administrators)',
    ],
    primaryRoute: '/dashboard/tasks',
    primaryCta: 'Open Task Board',
  },
];

const FEATURE_MODULES = [
  {
    title: 'Task Workspace',
    href: '/dashboard/tasks',
    icon: CheckSquare,
    description: 'Create tasks, switch stages, and browse Grid, Swimlanes, Board, and Table views.',
    access: 'Full Access',
  },
  {
    title: 'Workload & Capacity',
    href: '/dashboard/workload',
    icon: Activity,
    description: 'Real-time utilization heatmap showing overloaded, optimal, and available staff.',
    access: 'Full Access',
  },
  {
    title: 'Smart Task Assignment',
    href: '/dashboard/smart-assign',
    icon: Sliders,
    description: '4-factor candidate scoring with recommendation accept and override controls.',
    access: 'Full Access',
  },
  {
    title: 'Timesheets & Effort',
    href: '/dashboard/timesheets',
    icon: Clock,
    description: 'Log daily project hours and approve or review submitted effort entries.',
    access: 'Full Access',
  },
  {
    title: 'Leaves & Holidays',
    href: '/dashboard/leaves',
    icon: Calendar,
    description: 'Apply for leave, manage approvals, and inspect capacity holiday deductions.',
    access: 'Full Access',
  },
  {
    title: 'Reports & Analytics',
    href: '/dashboard/reports',
    icon: BarChart3,
    description: 'Department utilization charts, estimated vs actual hours, and CSV export.',
    access: 'Full Access + CSV',
  },
  {
    title: 'Branches & Org',
    href: '/dashboard/organization',
    icon: Building2,
    description: 'Inspect branches, add centres, and view staff directory (Create Profile is Admin-only).',
    access: 'Org Access',
  },
];

export default function VisitorDashboardPage() {
  const { user, login } = useAuthStore();
  const [stats, setStats] = useState<any>(null);
  const [centres, setCentres] = useState<any[]>([]);
  const [activeRoleTab, setActiveRoleTab] = useState<ShowcaseRoleKey>('admin');
  const [isLoading, setIsLoading] = useState(true);
  const [switchingRole, setSwitchingRole] = useState<string | null>(null);

  const fetchVisitorDashboard = (forceFresh = false) => {
    const opts = forceFresh ? { noCache: true } : { swr: true };
    Promise.all([
      api.get('/dashboard/stats', opts).then((res: any) => {
        if (res.success) setStats(res.data);
      }),
      api.get('/centres/summary', { ttlMs: 60000, ...opts }).then((res: any) => {
        if (res.success) setCentres(res.data || []);
      }),
    ])
      .catch((err) => console.error(err))
      .finally(() => setIsLoading(false));
  };

  useEffect(() => {
    fetchVisitorDashboard(false);
    const onRefresh = () => fetchVisitorDashboard(true);
    window.addEventListener('worksphere:refresh', onRefresh);
    return () => window.removeEventListener('worksphere:refresh', onRefresh);
  }, []);

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-800 border-t-transparent" />
      </div>
    );
  }

  const overview = stats?.overview || {};
  const deptBreakdown = stats?.departmentBreakdown || [];
  const recentTasks = stats?.recentTasks || [];
  const activeRoleSpec =
    ROLE_SHOWCASE_SPECS.find((item) => item.key === activeRoleTab) || ROLE_SHOWCASE_SPECS[0];

  const verifiedContact = user?.email || (user as any)?.phone || 'OTP Verified Guest';

  return (
    <div className="space-y-6">
      {/* Header & Security Notice */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">
              Visitor Portal Workspace
            </h1>
            <Badge variant="outline" className="bg-blue-50 text-blue-800 border-blue-200 gap-1">
              <ShieldCheck className="h-3 w-3" />
              4-Role Live Visitor Access
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Signed in as <span className="font-medium text-slate-700">{user?.firstName} {user?.lastName}</span> ({verifiedContact}). Launch any of the 4 live portals below without login — Manager, Team Lead, and Employee share the same Bangalore team to test end-to-end task assignment, submission, and approval.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button href="/dashboard/tasks" size="sm" variant="default" className="gap-1.5 text-xs">
            <CheckSquare className="h-3.5 w-3.5" />
            <span>Task Board</span>
          </Button>
          <Button href="/dashboard/reports" size="sm" variant="teal" className="gap-1.5 text-xs">
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Reports &amp; Analytics</span>
          </Button>
          <Button href="/dashboard/workload" size="sm" variant="success" className="gap-1.5 text-xs">
            <Activity className="h-3.5 w-3.5" />
            <span>Workload Heatmap</span>
          </Button>
        </div>
      </div>

      {/* 4 Live Connected Roles Launcher (No Login Required) */}
      <Card className="border-blue-200 bg-gradient-to-br from-blue-50/60 via-white to-slate-50/60 p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#172033]">
              Launch Any of the 4 Portals Instantly (Full Features • No Login)
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Same-Team Workflow: <strong>Manager (Monalisa Mahanta)</strong> assigns &rarr; <strong>Employee (Shraddha Bhardwaj)</strong> uploads &amp; submits stage work &rarr; <strong>Team Lead (Khushi Bhadana)</strong> / <strong>Manager</strong> approves &rarr; <strong>Admin (Pranitha Saripudi)</strong> oversees all org telemetry &amp; profiles.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {EVALUATOR_ROLE_CARDS.map((card) => {
            const Icon = card.icon;
            const isBusy = switchingRole === card.role;
            return (
              <div
                key={card.role}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-all ${card.accentClass}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${card.badgeClass}`}>
                      <Icon className="h-3 w-3" />
                      {card.label}
                    </span>
                    <span className="text-[10px] font-medium text-[#64748B]">{card.teamTag.split('•')[0].trim()}</span>
                  </div>
                  <p className="text-xs font-semibold text-[#172033]">{card.persona}</p>
                  <p className="text-[11px] text-[#64748B] leading-relaxed">{card.highlights}</p>
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="default"
                  disabled={!!switchingRole}
                  onClick={async () => {
                    setSwitchingRole(card.role);
                    const ok = await enterEvaluatorRole(card.role, login);
                    if (!ok) setSwitchingRole(null);
                  }}
                  className="w-full gap-1.5 text-xs bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                >
                  <span>{isBusy ? `Opening ${card.label}...` : `Open ${card.label}`}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            );
          })}
        </div>
      </Card>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Employees</span>
            <Users className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <AnimatedNumber value={overview.totalEmployees || 0} className="text-xl font-semibold text-slate-900 mt-1.5 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Centres</span>
            <Building2 className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <AnimatedNumber value={overview.totalCentres || 0} className="text-xl font-semibold text-slate-900 mt-1.5 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Departments</span>
            <Layers className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <AnimatedNumber value={overview.totalDepartments || 0} className="text-xl font-semibold text-slate-900 mt-1.5 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Projects</span>
            <Briefcase className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <AnimatedNumber value={overview.totalProjects || 0} className="text-xl font-semibold text-slate-900 mt-1.5 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Active Tasks</span>
            <CheckSquare className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <AnimatedNumber value={overview.activeTasks || 0} className="text-xl font-semibold text-slate-900 mt-1.5 block" />
        </Card>
        <Card className="p-3.5 bg-white border-slate-200 ws-interactive-card ws-fade-rise">
          <div className="flex items-center justify-between text-slate-500 text-xs">
            <span>Pending Reviews</span>
            <Clock className="h-3.5 w-3.5 text-slate-400" />
          </div>
          <AnimatedNumber
            value={(overview.pendingTimesheets || 0) + (overview.pendingLeaves || 0)}
            className="text-xl font-semibold text-slate-900 mt-1.5 block"
          />
        </Card>
      </div>

      {/* Role Architecture Explorer */}
      <Card className="border-slate-200 bg-white overflow-hidden">
        <CardHeader className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              Role Perspectives &amp; Security Boundaries
            </CardTitle>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect what each WorkSphere role provides and which administrative mutations remain locked for visitors
            </p>
          </div>
          <div className="flex flex-wrap gap-1 p-1 rounded-lg bg-slate-100 border border-slate-200">
            {ROLE_SHOWCASE_SPECS.map((spec) => (
              <button
                key={spec.key}
                type="button"
                onClick={() => setActiveRoleTab(spec.key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                  activeRoleTab === spec.key
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {spec.key === 'lead' ? 'Team Lead' : spec.key}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="p-5 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{activeRoleSpec.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{activeRoleSpec.subtitle}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <ReviewerDemoButton
                role={activeRoleTab}
                label={`Open Live ${activeRoleTab === 'lead' ? 'Team Lead' : activeRoleTab.charAt(0).toUpperCase() + activeRoleTab.slice(1)} Portal (Full Features)`}
                showArrow={true}
                className="h-8 px-3 rounded-md text-xs"
              />
              <Button href={activeRoleSpec.primaryRoute} size="sm" variant="outline" className="gap-1.5 text-xs shrink-0">
                <span>{activeRoleSpec.primaryCta}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">{activeRoleSpec.summary}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-emerald-50/50 border border-emerald-200/80 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Enabled in Visitor Profile</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-700">
                {activeRoleSpec.inspectableCapabilities.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0" />
                <span>Protected Rights (Blocked for Visitors)</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600">
                {activeRoleSpec.protectedAdminActions.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Lock className="h-3 w-3 text-slate-400 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Interactive Feature Directory */}
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Application Features Directory</h2>
          <p className="text-xs text-slate-500">
            Select any workspace module below to inspect live enterprise data in read-only evaluation mode
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {FEATURE_MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.href}
                href={mod.href}
                className="group p-4 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-all flex flex-col justify-between gap-3 ws-interactive-card"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                      <Icon className="h-4 w-4" />
                    </div>
                    <Badge variant="outline" className="text-[10px] bg-slate-50 text-slate-600 border-slate-200">
                      {mod.access}
                    </Badge>
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">{mod.description}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600">
                  Open module <ArrowUpRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Live Enterprise Snapshot: Departments & Recent Deliverables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-slate-200 overflow-hidden">
          <CardHeader className="border-b border-slate-100 pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold text-slate-900">
              Department &amp; Branch Snapshot
            </CardTitle>
            <span className="text-xs text-slate-500 tabular-nums">{centres.length} Branches</span>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="px-4 py-2.5">Department</th>
                  <th className="px-4 py-2.5 text-right">Members</th>
                  <th className="px-4 py-2.5 text-right">Active Tasks</th>
                  <th className="px-4 py-2.5 text-right">Total Tasks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deptBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-400">
                      No department data loaded.
                    </td>
                  </tr>
                ) : (
                  deptBreakdown.map((d: any) => (
                    <tr key={d.departmentId} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 font-medium text-slate-900">{d.name}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-700">{d.memberCount}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-blue-700 font-medium">{d.activeTasks}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{d.totalTasks}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card className="border-slate-200 overflow-hidden">
          <CardHeader className="border-b border-slate-100 pb-3 flex flex-row items-center justify-between">
            <CardTitle className="text-sm font-semibold text-slate-900">
              Recent Workflow Tasks (Read-Only)
            </CardTitle>
            <Link href="/dashboard/tasks" className="text-xs font-medium text-blue-600 hover:underline">
              View All
            </Link>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="px-4 py-2.5">Task</th>
                  <th className="px-4 py-2.5">Assignee</th>
                  <th className="px-4 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTasks.slice(0, 6).map((t: any) => (
                  <tr key={t._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-[11px] text-slate-500 mr-1.5">{t.key}</span>
                      <span className="font-medium text-slate-900">{t.title}</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {t.assignee ? `${t.assignee.firstName} ${t.assignee.lastName}` : 'Unassigned'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Badge variant="outline" className="capitalize text-[10px]">
                        {String(t.status || '').replace('_', ' ')}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
