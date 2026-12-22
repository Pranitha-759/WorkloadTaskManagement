'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Kanban,
  Activity,
  Clock,
  BarChart3,
  Building2,
  Search,
  Bell,
  ChevronRight,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';

interface RoleSnapshot {
  id: string;
  label: string;
  userName: string;
  userRole: string;
  subtitle: string;
  kpis: {
    activeTasks: string;
    activeLabel: string;
    utilization: string;
    utilLabel: string;
    dailyStd: string;
    dailyLabel: string;
    atRisk: string;
    riskLabel: string;
  };
  distribution: {
    inProgress: number;
    completed: number;
    overdue: number;
  };
  priority: {
    high: number;
    medium: number;
    low: number;
  };
}

const ROLE_SNAPSHOTS: RoleSnapshot[] = [
  {
    id: 'admin',
    label: 'Admin',
    userName: 'Pranitha Saripudi',
    userRole: 'Chief Technology Officer',
    subtitle: 'Organization workload and capacity across 50 team members',
    kpis: {
      activeTasks: '59',
      activeLabel: 'Total Sprint Tasks',
      utilization: '84%',
      utilLabel: 'Org Utilization',
      dailyStd: '8.5 hrs',
      dailyLabel: '6-Day Workweek',
      atRisk: '3 Tasks',
      riskLabel: 'Overdue Watch',
    },
    distribution: { inProgress: 71, completed: 24, overdue: 5 },
    priority: { high: 19, medium: 28, low: 12 },
  },
  {
    id: 'manager',
    label: 'Manager',
    userName: 'Monalisa Mahanta',
    userRole: 'Engineering Director',
    subtitle: 'Full Stack, AI, Design, and Exam Ops delivery capacity',
    kpis: {
      activeTasks: '20',
      activeLabel: 'Direct Reports',
      utilization: '79%',
      utilLabel: 'Team Utilization',
      dailyStd: '8.5 hrs',
      dailyLabel: 'Leave Deducted',
      atRisk: '1 Task',
      riskLabel: 'Near Threshold',
    },
    distribution: { inProgress: 66, completed: 29, overdue: 5 },
    priority: { high: 8, medium: 11, low: 5 },
  },
  {
    id: 'lead',
    label: 'Team Lead',
    userName: 'Khushi Bhadana',
    userRole: 'Lead Architect',
    subtitle: 'Sprint stage progress and 4-factor skill assignment queue',
    kpis: {
      activeTasks: '14',
      activeLabel: 'Board Deliverables',
      utilization: '76%',
      utilLabel: 'Sprint Balance',
      dailyStd: '94/100',
      dailyLabel: 'Avg Skill Fit',
      atRisk: '0 Tasks',
      riskLabel: 'Blocked Items',
    },
    distribution: { inProgress: 62, completed: 34, overdue: 4 },
    priority: { high: 6, medium: 9, low: 3 },
  },
  {
    id: 'employee',
    label: 'Employee',
    userName: 'Shraddha Bhardwaj',
    userRole: 'Full Stack Developer',
    subtitle: 'Assigned tasks, timesheet ledger, and leave balance',
    kpis: {
      activeTasks: '2',
      activeLabel: 'Active Tasks',
      utilization: '68%',
      utilLabel: 'Sprint Load',
      dailyStd: '51 hrs',
      dailyLabel: 'Weekly Capacity',
      atRisk: '14 Days',
      riskLabel: 'Leave Balance',
    },
    distribution: { inProgress: 50, completed: 50, overdue: 0 },
    priority: { high: 1, medium: 1, low: 1 },
  },
];

const CAPACITY_ROWS = [
  {
    name: 'Shraddha Bhardwaj',
    role: 'Full Stack Dev',
    days: [
      { day: 'Mon', pct: 71, avail: '8.5h', plan: '6.0h', note: 'Normal sprint work' },
      { day: 'Tue', pct: 0, avail: '0.0h', plan: '0.0h', note: 'Centre Public Holiday (8.5h deducted)' },
      { day: 'Wed', pct: 82, avail: '8.5h', plan: '7.0h', note: 'API & UI milestone' },
      { day: 'Thu', pct: 59, avail: '4.25h', plan: '2.5h', note: 'Half-day approved leave (4.25h)' },
      { day: 'Fri', pct: 76, avail: '8.5h', plan: '6.5h', note: 'Review & QA handoff' },
      { day: 'Sat', pct: 47, avail: '8.5h', plan: '4.0h', note: 'Release verification' },
    ],
  },
  {
    name: 'Khushi Bhadana',
    role: 'Lead Architect',
    days: [
      { day: 'Mon', pct: 94, avail: '8.5h', plan: '8.0h', note: 'Near capacity — architecture review' },
      { day: 'Tue', pct: 0, avail: '0.0h', plan: '0.0h', note: 'Centre Public Holiday' },
      { day: 'Wed', pct: 118, avail: '8.5h', plan: '10.0h', note: 'Overloaded — overdue carryover flagged' },
      { day: 'Thu', pct: 88, avail: '8.5h', plan: '7.5h', note: 'Sprint stabilization' },
      { day: 'Fri', pct: 65, avail: '8.5h', plan: '5.5h', note: 'Headroom restored after rebalance' },
      { day: 'Sat', pct: 52, avail: '8.5h', plan: '4.4h', note: 'Deployment checks' },
    ],
  },
  {
    name: 'Shradda Iyer',
    role: 'AI Developer',
    days: [
      { day: 'Mon', pct: 65, avail: '8.5h', plan: '5.5h', note: 'Model evaluation & prompt tuning' },
      { day: 'Tue', pct: 0, avail: '0.0h', plan: '0.0h', note: 'Centre Public Holiday' },
      { day: 'Wed', pct: 71, avail: '8.5h', plan: '6.0h', note: 'Tool calling verification' },
      { day: 'Thu', pct: 71, avail: '8.5h', plan: '6.0h', note: 'Vector search optimization' },
      { day: 'Fri', pct: 59, avail: '8.5h', plan: '5.0h', note: 'Healthy capacity headroom (+3.5h)' },
      { day: 'Sat', pct: 41, avail: '8.5h', plan: '3.5h', note: 'Doubt mentoring slot open' },
    ],
  },
];

const INITIAL_STAGES = [
  { id: 1, title: 'Requirements & Scope', owner: 'Khushi Bhadana', role: 'Lead Architect', done: true },
  { id: 2, title: 'Core API & Schema', owner: 'Shraddha Bhardwaj', role: 'Full Stack Dev', done: true },
  { id: 3, title: 'QA & Regression Verification', owner: 'Shravya Reddy', role: 'QA Engineer', done: false },
  { id: 4, title: 'Director Sign-off', owner: 'Monalisa Mahanta', role: 'Manager', done: false },
];

type PreviewModule = 'overview' | 'capacity' | 'stages';

const SIDEBAR_MODULES: { id: PreviewModule; label: string; icon: any }[] = [
  { id: 'overview', label: 'Operations Overview', icon: LayoutDashboard },
  { id: 'capacity', label: 'Capacity Matrix', icon: Activity },
  { id: 'stages', label: 'Stage Execution', icon: Kanban },
];

export const HeroOperationsPreview: React.FC = () => {
  const [roleId, setRoleId] = useState<string>('admin');
  const [activeModule, setActiveModule] = useState<PreviewModule>('overview');
  const [selectedCell, setSelectedCell] = useState<{
    name: string;
    day: string;
    pct: number;
    avail: string;
    plan: string;
    note: string;
  }>({
    name: CAPACITY_ROWS[1].name,
    ...CAPACITY_ROWS[1].days[2],
  });
  const [stages, setStages] = useState(INITIAL_STAGES);

  const current = ROLE_SNAPSHOTS.find((r) => r.id === roleId) || ROLE_SNAPSHOTS[0];
  const totalPriority = current.priority.high + current.priority.medium + current.priority.low;
  const highPct = (current.priority.high / totalPriority) * 100;
  const medPct = (current.priority.medium / totalPriority) * 100;

  const C = 276.46;
  const highDash = (highPct / 100) * C;
  const medDash = (medPct / 100) * C;
  const lowDash = C - highDash - medDash;

  const doneStagesCount = stages.filter((s) => s.done).length;
  const stagePct = Math.round((doneStagesCount / stages.length) * 100);

  const getCellStyle = (pct: number) => {
    if (pct === 0) return 'bg-[#F8FAFC] text-[#94A3B8] border-[#E2E8F0]';
    if (pct > 100) return 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA] font-semibold';
    if (pct >= 90) return 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A] font-semibold';
    if (pct >= 70) return 'bg-[#EFF6FF] text-[#2563EB] border-[#BFDBFE]';
    return 'bg-[#F0FDF4] text-[#16A34A] border-[#BBF7D0]';
  };

  return (
    <div className="mx-auto max-w-5xl rounded-xl border border-[#E2E8F0] bg-white shadow-[0_12px_36px_-16px_rgba(23,36,58,0.12)] overflow-hidden text-left ws-fade-rise ws-stagger-3">
      <div className="grid grid-cols-1 md:grid-cols-12 min-h-[430px]">
        {/* Left Embedded App Sidebar */}
        <aside className="hidden md:flex md:col-span-3 flex-col justify-between border-r border-[#E2E8F0] bg-[#FFFFFF] p-4">
          <div>
            <div className="flex items-center gap-2.5 px-2 pb-3.5 border-b border-[#E2E8F0]">
              <BrandLogo size="xs" />
              <div>
                <p className="text-[13px] font-semibold text-[#172033] leading-tight">WorkSphere</p>
                <p className="text-[10px] text-[#64748B]">Workforce Operations</p>
              </div>
            </div>

            <p className="px-2.5 pt-4 pb-1.5 text-[11px] font-medium text-[#64748B]">
              Interactive Modules
            </p>
            <nav className="space-y-1">
              {SIDEBAR_MODULES.map((item) => {
                const Icon = item.icon;
                const active = activeModule === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveModule(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-xs text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold border border-[#BFDBFE]/70'
                        : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#172033] border border-transparent'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-2 border-t border-[#F1F5F9] mt-2 space-y-1">
                {[
                  { label: 'Timesheet Ledger', icon: Clock },
                  { label: 'Analytics & CSV', icon: BarChart3 },
                  { label: '4 Regional Centres', icon: Building2 },
                ].map((staticItem) => {
                  const Icon = staticItem.icon;
                  return (
                    <Link
                      key={staticItem.label}
                      href="/login"
                      className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#172033] transition-colors"
                    >
                      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} />
                      <span className="truncate">{staticItem.label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          </div>

          <div className="pt-3 border-t border-[#E2E8F0] px-2 flex items-center justify-between text-[11px] text-[#64748B]">
            <span>Bengaluru HQ</span>
            <span className="inline-flex items-center gap-1.5 text-[#16A34A] font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />
              Live
            </span>
          </div>
        </aside>

        {/* Main Workspace Canvas */}
        <div className="md:col-span-9 flex flex-col bg-[#F6F8FB]">
          {/* Preview Top Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#E2E8F0] bg-white">
            <div>
              <h3 className="text-sm font-semibold text-[#172033] leading-tight">
                {activeModule === 'overview'
                  ? `${current.label} Operations`
                  : activeModule === 'capacity'
                  ? 'Weekly Capacity Matrix (6d × 8.5h)'
                  : 'Task WS-158 — Stage & Stakeholder Tracker'}
              </h3>
              <p className="text-[11px] text-[#64748B] mt-0.5">
                {activeModule === 'overview'
                  ? current.subtitle
                  : activeModule === 'capacity'
                  ? 'Click any daily utilization cell to inspect capacity deduction and planned tasks'
                  : 'Click any stage milestone to toggle completion progress interactively'}
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <Link
                href="/login"
                className="hidden sm:flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] text-[#64748B] hover:border-slate-300 transition-colors w-36"
              >
                <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={1.5} />
                <span>Search tasks...</span>
              </Link>

              <div className="flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1">
                <div className="flex h-6 w-6 items-center justify-center rounded bg-[#17243A] text-[10px] font-semibold text-white">
                  {current.userName
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </div>
                <div className="hidden sm:block leading-tight">
                  <p className="text-[11px] font-medium text-[#172033]">{current.userName}</p>
                  <p className="text-[10px] text-[#64748B]">{current.userRole}</p>
                </div>
                <Bell className="h-3.5 w-3.5 text-[#94A3B8] ml-1" strokeWidth={1.5} />
              </div>
            </div>
          </div>

          {/* Interactive Perspective & Module Switcher */}
          <div className="px-5 pt-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex md:hidden items-center gap-1 rounded-md border border-[#E2E8F0] bg-white p-0.5">
              {SIDEBAR_MODULES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setActiveModule(m.id)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors ${
                    activeModule === m.id ? 'bg-[#2563EB] text-white' : 'text-[#64748B]'
                  }`}
                >
                  {m.id === 'overview' ? 'Overview' : m.id === 'capacity' ? 'Heatmap' : 'Stages'}
                </button>
              ))}
            </div>

            <span className="hidden md:inline text-[11px] font-medium text-[#64748B]">
              Role Perspective
            </span>

            <div className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white p-0.5">
              {ROLE_SNAPSHOTS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRoleId(r.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                    r.id === roleId
                      ? 'bg-[#17243A] text-white'
                      : 'text-[#64748B] hover:text-[#172033]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {activeModule === 'overview' && (
            <>
              {/* 4 Clean Neutral KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 px-5 pt-3.5">
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
                  <p className="text-[11px] text-[#64748B]">{current.kpis.activeLabel}</p>
                  <p className="text-xl font-semibold tabular-nums text-[#172033] mt-1">
                    {current.kpis.activeTasks}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
                  <p className="text-[11px] text-[#64748B]">{current.kpis.utilLabel}</p>
                  <p className="text-xl font-semibold tabular-nums text-[#2563EB] mt-1">
                    {current.kpis.utilization}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
                  <p className="text-[11px] text-[#64748B]">{current.kpis.dailyLabel}</p>
                  <p className="text-xl font-semibold tabular-nums text-[#172033] mt-1">
                    {current.kpis.dailyStd}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E2E8F0] bg-white p-3.5">
                  <p className="text-[11px] text-[#64748B]">{current.kpis.riskLabel}</p>
                  <p className="text-xl font-semibold tabular-nums text-[#172033] mt-1">
                    {current.kpis.atRisk}
                  </p>
                </div>
              </div>

              {/* Analytics Row */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-5 flex-1">
                <div className="lg:col-span-7 rounded-lg border border-[#E2E8F0] bg-white p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-xs font-semibold text-[#172033]">
                      Task Status Distribution
                    </h4>
                    <button
                      type="button"
                      onClick={() => setActiveModule('stages')}
                      className="text-[11px] font-medium text-[#2563EB] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      Inspect Stages
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-3 items-end">
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                        <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                        <span>In Progress</span>
                      </div>
                      <p className="text-lg font-semibold tabular-nums text-[#172033]">
                        {current.distribution.inProgress}%
                      </p>
                      <div className="h-14 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] p-1.5 flex items-end">
                        <div
                          className="w-full rounded-sm bg-[#2563EB] transition-[height] duration-300"
                          style={{ height: `${Math.max(25, current.distribution.inProgress)}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                        <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
                        <span>Completed</span>
                      </div>
                      <p className="text-lg font-semibold tabular-nums text-[#172033]">
                        {current.distribution.completed}%
                      </p>
                      <div className="h-14 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] p-1.5 flex items-end">
                        <div
                          className="w-full rounded-sm bg-[#16A34A] transition-[height] duration-300"
                          style={{ height: `${Math.max(25, current.distribution.completed)}%` }}
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-[11px] text-[#64748B]">
                        <span className="h-2 w-2 rounded-full bg-[#D97706]" />
                        <span>Overdue</span>
                      </div>
                      <p className="text-lg font-semibold tabular-nums text-[#172033]">
                        {current.distribution.overdue}%
                      </p>
                      <div className="h-14 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] p-1.5 flex items-end">
                        <div
                          className="w-full rounded-sm bg-[#D97706] transition-[height] duration-300"
                          style={{
                            height:
                              current.distribution.overdue > 0
                                ? `${Math.max(20, current.distribution.overdue * 4)}%`
                                : '12%',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-5 rounded-lg border border-[#E2E8F0] bg-white p-4 flex flex-col justify-between">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="text-xs font-semibold text-[#172033]">Task Priority</h4>
                      <p className="text-[11px] text-[#64748B]">Distribution across sprint</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModule('capacity')}
                      className="text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Capacity
                    </button>
                  </div>

                  <div className="my-3 flex items-center justify-center">
                    <div className="relative h-28 w-28">
                      <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90">
                        <circle
                          cx="56"
                          cy="56"
                          r="44"
                          fill="none"
                          stroke="#17243A"
                          strokeWidth="15"
                          strokeDasharray={`${highDash} ${C}`}
                          strokeDashoffset="0"
                        />
                        <circle
                          cx="56"
                          cy="56"
                          r="44"
                          fill="none"
                          stroke="#2563EB"
                          strokeWidth="15"
                          strokeDasharray={`${medDash} ${C}`}
                          strokeDashoffset={-highDash}
                        />
                        <circle
                          cx="56"
                          cy="56"
                          r="44"
                          fill="none"
                          stroke="#CBD5E1"
                          strokeWidth="15"
                          strokeDasharray={`${lowDash} ${C}`}
                          strokeDashoffset={-(highDash + medDash)}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-sm font-semibold tabular-nums text-[#172033]">
                          {totalPriority}
                        </span>
                        <span className="text-[10px] text-[#64748B]">Tasks</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#64748B]">
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <span className="h-2 w-2 rounded-full bg-[#17243A]" />
                      High: <strong className="font-medium text-[#172033]">{current.priority.high}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
                      Med: <strong className="font-medium text-[#172033]">{current.priority.medium}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <span className="h-2 w-2 rounded-full bg-[#CBD5E1]" />
                      Low: <strong className="font-medium text-[#172033]">{current.priority.low}</strong>
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeModule === 'capacity' && (
            <div className="p-5 space-y-4 flex-1">
              <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[11px] font-medium text-[#64748B]">
                      <th className="py-2.5 px-3">Employee</th>
                      {CAPACITY_ROWS[0].days.map((d) => (
                        <th key={d.day} className="py-2.5 px-2 text-center">
                          {d.day}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {CAPACITY_ROWS.map((row) => (
                      <tr key={row.name} className="hover:bg-[#F8FAFC]/60">
                        <td className="py-2.5 px-3">
                          <p className="font-semibold text-[#172033] text-xs">{row.name}</p>
                          <p className="text-[10px] text-[#64748B]">{row.role}</p>
                        </td>
                        {row.days.map((cell) => {
                          const isSelected =
                            selectedCell.name === row.name && selectedCell.day === cell.day;
                          return (
                            <td key={cell.day} className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => setSelectedCell({ name: row.name, ...cell })}
                                className={`w-full py-1.5 rounded border text-[11px] tabular-nums transition-colors cursor-pointer ${getCellStyle(
                                  cell.pct
                                )} ${isSelected ? 'ring-2 ring-[#2563EB]' : ''}`}
                              >
                                {cell.pct}%
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-semibold text-[#172033]">
                    {selectedCell.name} &mdash; {selectedCell.day} Breakdown
                  </p>
                  <p className="text-[11px] text-[#64748B] mt-0.5">{selectedCell.note}</p>
                </div>
                <div className="flex items-center gap-4 text-[11px] tabular-nums">
                  <span>
                    Available: <strong className="text-[#172033]">{selectedCell.avail}</strong>
                  </span>
                  <span>
                    Planned: <strong className="text-[#2563EB]">{selectedCell.plan}</strong>
                  </span>
                  <span>
                    Util: <strong className="text-[#172033]">{selectedCell.pct}%</strong>
                  </span>
                </div>
              </div>
            </div>
          )}

          {activeModule === 'stages' && (
            <div className="p-5 space-y-4 flex-1">
              <div className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-semibold text-[#2563EB]">WS-158</span>
                    <h4 className="text-sm font-semibold text-[#172033]">
                      Multi-Branch Capacity Portal Delivery
                    </h4>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-[#172033] px-2.5 py-1 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                    {doneStagesCount}/{stages.length} Done ({stagePct}%)
                  </span>
                </div>

                <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-lg">
                  {stages.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        setStages((prev) =>
                          prev.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x))
                        )
                      }
                      className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-[#F8FAFC] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        {st.done ? (
                          <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
                        ) : (
                          <Circle className="h-4 w-4 text-[#94A3B8] shrink-0" />
                        )}
                        <div>
                          <p className="text-xs font-medium text-[#172033]">
                            Stage {st.id}: {st.title}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {st.role} &bull; {st.owner}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                          st.done
                            ? 'bg-[#F0FDF4] text-[#16A34A]'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        {st.done ? 'Done' : 'Pending'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
