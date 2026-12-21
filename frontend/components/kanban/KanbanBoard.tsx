'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Clock,
  Sliders,
  List,
  Columns,
  LayoutGrid,
  Users,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  AlertTriangle,
  Layers,
  Pencil,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { Task, TaskStatus } from '../../types';
import { Badge } from '../ui/badge';
import { Card } from '../ui/card';
import { UserAvatar } from '../ui/UserAvatar';
import { SmartAssignModal } from '../smart-assign/SmartAssignModal';
import { TaskStageStepper } from '../tasks/TaskStageStepper';
import { EditTaskModal, DeleteTaskDialog } from '../tasks/EditTaskModal';

const COLUMNS: { id: TaskStatus; label: string; dotColor: string; barColor: string }[] = [
  { id: 'todo', label: 'To Do', dotColor: 'bg-slate-400', barColor: 'bg-slate-300' },
  { id: 'in_progress', label: 'In Progress', dotColor: 'bg-blue-600', barColor: 'bg-blue-600' },
  { id: 'under_review', label: 'Under Review', dotColor: 'bg-amber-500', barColor: 'bg-amber-500' },
  { id: 'blocked', label: 'Blocked', dotColor: 'bg-red-600', barColor: 'bg-red-600' },
  { id: 'completed', label: 'Completed', dotColor: 'bg-emerald-600', barColor: 'bg-emerald-500' },
];

type ViewMode = 'grid' | 'swimlanes' | 'kanban' | 'list';

function computeProgress(task: Task): number {
  if (task.stageSummary && task.stageSummary.totalStages > 0) {
    return task.stageSummary.percentage;
  }
  if (task.stages && task.stages.length > 0) {
    const done = task.stages.filter((s) => s.status === 'completed').length;
    return Math.round((done / task.stages.length) * 100);
  }
  const custom = (task as any).progress;
  if (typeof custom === 'number') return custom;
  if (task.status === 'completed') return 100;
  if (task.status === 'under_review') return 85;
  if (task.status === 'in_progress') {
    return Math.max(25, Math.min(95, Math.round(((task.actualHours || 0) / (task.estimatedHours || 1)) * 100)));
  }
  if (task.status === 'blocked') return 20;
  return 0;
}

function getStageMeta(task: Task) {
  const stages = [...(task.stages || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  if (task.stageSummary) {
    return { stages, ...task.stageSummary };
  }
  const totalStages = stages.length;
  const doneList = stages.filter((s) => s.status === 'completed');
  const pendingList = stages.filter((s) => s.status !== 'completed');
  return {
    stages,
    totalStages,
    completedStages: doneList.length,
    pendingStages: pendingList.length,
    lastCompletedStage: doneList.length > 0 ? doneList[doneList.length - 1].title : null,
    nextPendingStage: pendingList.length > 0 ? pendingList[0].title : null,
    pendingStageTitles: pendingList.map((s) => s.title),
    percentage: totalStages > 0 ? Math.round((doneList.length / totalStages) * 100) : 0,
  };
}

function getProgressBarTone(status: TaskStatus): string {
  switch (status) {
    case 'completed':
      return 'bg-emerald-500';
    case 'under_review':
      return 'bg-amber-500';
    case 'in_progress':
      return 'bg-blue-600';
    case 'blocked':
      return 'bg-red-500';
    default:
      return 'bg-slate-300';
  }
}

export const KanbanBoard: React.FC = () => {
  const router = useRouter();
  const { user } = useAuthStore();
  const isManager = user?.role === 'manager' || user?.role === 'lead';
  const [managerScope, setManagerScope] = useState<'mine' | 'team' | 'all'>(() => {
    if (typeof window !== 'undefined') {
      const param = new URLSearchParams(window.location.search).get('scope');
      if (param === 'all' || param === 'mine') return param;
    }
    return 'team';
  });
  const [tasks, setTasks] = useState<Task[]>([]);
  const [centres, setCentres] = useState<any[]>([]);
  const [centreFilter, setCentreFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [activeStage, setActiveStage] = useState<TaskStatus | 'all'>('all');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [collapsedLanes, setCollapsedLanes] = useState<Record<string, boolean>>({});

  // Smart assign, edit, and delete modal state
  const canEditOrDeleteTask = ['admin', 'manager', 'visitor'].includes(user?.role || '');
  const [smartAssignTask, setSmartAssignTask] = useState<Task | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);

  const fetchTasks = async (scopeOverride: 'mine' | 'team' | 'all' = managerScope, forceFresh = false) => {
    try {
      if (!forceFresh) setIsLoading(true);
      const tasksEndpoint = isManager ? `/tasks?scope=${scopeOverride}` : '/tasks';
      const reqOpts = forceFresh ? { noCache: true } : undefined;
      const [tasksRes, centresRes]: [any, any] = await Promise.all([
        api.get(tasksEndpoint, reqOpts),
        api.get('/centres', reqOpts).catch(() => ({ data: [] })),
      ]);
      if (tasksRes.success) {
        setTasks(tasksRes.data || []);
      }
      if (centresRes.success) {
        setCentres(centresRes.data || []);
      }
    } catch (err) {
      console.error('Failed to load tasks', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks(managerScope, false);
    const onRefresh = () => fetchTasks(managerScope, true);
    window.addEventListener('worksphere:refresh', onRefresh);
    return () => window.removeEventListener('worksphere:refresh', onRefresh);
  }, [managerScope, isManager]);

  const handleStatusChange = async (taskId: string, newStatus: TaskStatus) => {
    try {
      setTasks((prev) =>
        prev.map((t) => (t._id === taskId ? { ...t, status: newStatus } : t))
      );
      await api.patch(`/tasks/${taskId}`, { status: newStatus });
    } catch (err: any) {
      console.error('Failed to update status', err);
      if (typeof window !== 'undefined' && err?.message) {
        alert(err.message);
      }
      fetchTasks();
    }
  };

  // Base search/priority/branch filters (used for stage counts)
  const baseFilteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (
        search &&
        !t.title.toLowerCase().includes(search.toLowerCase()) &&
        !t.key.toLowerCase().includes(search.toLowerCase()) &&
        !(t.description || '').toLowerCase().includes(search.toLowerCase())
      ) {
        return false;
      }
      if (priorityFilter && t.priority !== priorityFilter) return false;
      if (centreFilter) {
        const taskCentreId =
          (t.department as any)?.centreId?._id ||
          (t.department as any)?.centreId ||
          (t.assignee as any)?.centreId;
        if (taskCentreId && taskCentreId.toString() !== centreFilter) return false;
      }
      return true;
    });
  }, [tasks, search, priorityFilter, centreFilter]);

  // Stage-filtered tasks for Grid / Swimlanes / List
  const filteredTasks = useMemo(() => {
    if (activeStage === 'all' || viewMode === 'kanban') return baseFilteredTasks;
    return baseFilteredTasks.filter((t) => t.status === activeStage);
  }, [baseFilteredTasks, activeStage, viewMode]);

  // Grouped Swimlanes by Assignee
  const swimlanes = useMemo(() => {
    const groups = new Map<
      string,
      {
        id: string;
        name: string;
        title: string;
        avatar?: string;
        totalHours: number;
        tasks: Task[];
      }
    >();

    for (const task of filteredTasks) {
      const assigneeId = task.assignee?._id || 'unassigned';
      if (!groups.has(assigneeId)) {
        groups.set(assigneeId, {
          id: assigneeId,
          name: task.assignee
            ? `${task.assignee.firstName} ${task.assignee.lastName}`
            : 'Unassigned Queue',
          title: (task.assignee as any)?.title || 'Needs assignment',
          avatar: task.assignee?.avatar,
          totalHours: 0,
          tasks: [],
        });
      }
      const lane = groups.get(assigneeId)!;
      lane.tasks.push(task);
      lane.totalHours += task.estimatedHours || 0;
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (a.id === 'unassigned') return -1;
      if (b.id === 'unassigned') return 1;
      return b.totalHours - a.totalHours;
    });
  }, [filteredTasks]);

  const getPriorityBadge = (priority: string) => {
    switch (priority) {
      case 'critical':
        return <Badge variant="danger">Critical</Badge>;
      case 'high':
        return <Badge variant="warning">High</Badge>;
      case 'medium':
        return <Badge variant="secondary">Medium</Badge>;
      default:
        return <Badge variant="outline">Low</Badge>;
    }
  };

  const renderTaskCard = (task: Task, idx: number, compact = false) => {
    const progress = computeProgress(task);
    const stageMeta = getStageMeta(task);
    const fullName = task.assignee
      ? `${task.assignee.firstName} ${task.assignee.lastName || ''}`.trim()
      : '';
    const stageComments = (task.stages || []).flatMap((s: any) => s.comments || []);
    const stageCommentsCount = stageComments.length;
    const hasDelayOrBlocker = stageComments.some(
      (c: any) => c.reasonType === 'blocker' || c.reasonType === 'delay'
    );

    return (
      <Card
        key={task._id}
        onClick={() => router.push(`/dashboard/tasks/${task._id}`)}
        style={{ animationDelay: `${Math.min(idx * 30, 210)}ms` }}
        className="relative overflow-hidden p-3.5 bg-white border-slate-200 hover:border-slate-300 text-xs flex flex-col justify-between gap-3 group cursor-pointer ws-interactive-card ws-fade-rise"
      >
        {/* Top Metadata Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-semibold text-[11px] text-slate-500 group-hover:text-slate-900 transition-colors shrink-0">
              {task.key}
            </span>
            {getPriorityBadge(task.priority)}
          </div>

          <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1 shrink-0">
            <select
              value={task.status}
              onChange={(e) => handleStatusChange(task._id, e.target.value as TaskStatus)}
              className="text-[11px] bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded px-2 py-0.5 text-slate-700 font-medium focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="under_review">Under Review</option>
              <option value="blocked">Blocked</option>
              <option value="completed">Completed</option>
            </select>
            {canEditOrDeleteTask && (
              <>
                <button
                  type="button"
                  onClick={() => setEditingTask(task)}
                  title={`Edit ${task.key}`}
                  className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingTask(task)}
                  title={`Delete ${task.key}`}
                  className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Title & Description */}
        <div className="space-y-1">
          <h4 className="font-medium text-sm text-slate-900 leading-snug line-clamp-2 group-hover:text-blue-700 transition-colors">
            {task.title}
          </h4>
          {task.description && (
            <p
              className={`text-[11px] text-slate-600 leading-relaxed ${
                compact ? 'line-clamp-1' : 'line-clamp-2'
              }`}
              title={task.description}
            >
              {task.description}
            </p>
          )}
        </div>

        {/* Stage Completion Line Stepper (Distinct Colors + Stage Stakeholders) */}
        {stageMeta.totalStages > 0 && (
          <div className="space-y-1.5 pt-0.5">
            <TaskStageStepper stages={stageMeta.stages} variant="compact" />
            <div className="flex items-center justify-between gap-2 text-[10px]">
              <span className="font-semibold text-indigo-700 truncate">
                {stageMeta.completedStages}/{stageMeta.totalStages} Done
                {stageMeta.lastCompletedStage ? ` · Up to ${stageMeta.lastCompletedStage}` : ''}
              </span>
              <span className="font-semibold text-amber-700 shrink-0">
                {stageMeta.pendingStages} Pending
              </span>
            </div>
            {stageCommentsCount > 0 && (
              <div
                className={`inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded border ${
                  hasDelayOrBlocker
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-slate-50 text-slate-600 border-slate-200'
                }`}
              >
                {hasDelayOrBlocker ? (
                  <AlertTriangle className="h-2.5 w-2.5 text-amber-600" />
                ) : (
                  <MessageSquare className="h-2.5 w-2.5 text-[#2563EB]" />
                )}
                <span>
                  {stageCommentsCount} stage {hasDelayOrBlocker ? 'delay/blocker note' : 'note'}
                  {stageCommentsCount > 1 ? 's' : ''}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Bottom Bar: Assignee + Compact Telemetry */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
          {task.assignee ? (
            <div className="flex items-center gap-2 min-w-0" title={fullName}>
              <UserAvatar src={task.assignee.avatar} name={fullName} size="xs" />
              <span className="truncate font-medium text-slate-700">
                {compact ? task.assignee.firstName : fullName}
              </span>
            </div>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setSmartAssignTask(task);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 px-2 py-0.5 rounded border border-teal-200 transition-colors cursor-pointer"
              title="Recommend optimal assignee"
            >
              <Sliders className="h-3 w-3" />
              Assign
            </button>
          )}

          <div className="flex items-center gap-2.5 shrink-0 tabular-nums text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3 text-slate-400" />
              {task.estimatedHours}h
            </span>
            <span>
              {new Date(task.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}
            </span>
            <span className="font-semibold text-slate-700">{progress}%</span>
          </div>
        </div>

        {/* Clean Bottom Edge Progress Bar */}
        <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-slate-100">
          <div
            className={`h-full ws-bar-fill ${getProgressBarTone(task.status)}`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </Card>
    );
  };

  if (isLoading) {
    return (
      <div className="flex h-72 items-center justify-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-800 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Toolbar: Search, Filters, and 4-Way View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3.5 bg-white rounded-lg border border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="Search tasks by key or title..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="rounded-md border border-slate-200 bg-slate-50 focus:bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-slate-400 w-56"
          />
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
          >
            <option value="">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          {centres.length > 0 && (
            <select
              value={centreFilter}
              onChange={(e) => setCentreFilter(e.target.value)}
              className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700 bg-white focus:outline-none focus:ring-1 focus:ring-slate-400"
            >
              <option value="">All Branches</option>
              {centres.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}

          {isManager && (
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-md border border-slate-200">
              <button
                type="button"
                onClick={() => setManagerScope('mine')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  managerScope === 'mine'
                    ? 'bg-[#1E3A8A] text-white shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" />
                My Tasks
              </button>
              <button
                type="button"
                onClick={() => setManagerScope('team')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  managerScope === 'team'
                    ? 'bg-[#1E3A8A] text-white shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                My Team Tasks
              </button>
              <button
                type="button"
                onClick={() => setManagerScope('all')}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  managerScope === 'all'
                    ? 'bg-[#1E3A8A] text-white shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                All Tasks
              </button>
            </div>
          )}
        </div>

        {/* View Mode Switcher */}
        <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 self-start lg:self-auto">
          <button
            onClick={() => setViewMode('grid')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
              viewMode === 'grid' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Grid
          </button>
          <button
            onClick={() => setViewMode('swimlanes')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
              viewMode === 'swimlanes' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            By Member
          </button>
          <button
            onClick={() => setViewMode('kanban')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
              viewMode === 'kanban' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns className="h-3.5 w-3.5" />
            Board
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
              viewMode === 'list' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Table
          </button>
        </div>
      </div>

      {/* Horizontal Stage Filter Pills (for Grid, Swimlanes, Table) */}
      {viewMode !== 'kanban' && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <button
            onClick={() => setActiveStage('all')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors shrink-0 cursor-pointer ${
              activeStage === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span>All Tasks</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                activeStage === 'all' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {baseFilteredTasks.length}
            </span>
          </button>

          {COLUMNS.map((col) => {
            const count = baseFilteredTasks.filter((t) => t.status === col.id).length;
            const isActive = activeStage === col.id;
            return (
              <button
                key={col.id}
                onClick={() => setActiveStage(col.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium border transition-colors shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${isActive ? 'bg-white' : col.dotColor}`} />
                <span>{col.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* VIEW 1: Clean Responsive 3-Column Card Grid (Replaces repetitive tall line-by-line wall) */}
      {viewMode === 'grid' && (
        <div key={`grid-${activeStage}`} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredTasks.length === 0 ? (
            <div className="col-span-full p-12 text-center bg-white rounded-lg border border-slate-200 text-xs text-slate-400">
              No tasks match the selected filters.
            </div>
          ) : (
            filteredTasks.map((task, idx) => renderTaskCard(task, idx))
          )}
        </div>
      )}

      {/* VIEW 2: Grouped Horizontal Swimlanes by Team Member */}
      {viewMode === 'swimlanes' && (
        <div key={`lanes-${activeStage}`} className="space-y-3">
          {swimlanes.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-lg border border-slate-200 text-xs text-slate-400">
              No tasks found for this filter.
            </div>
          ) : (
            swimlanes.map((lane) => {
              const isCollapsed = !!collapsedLanes[lane.id];
              return (
                <div
                  key={lane.id}
                  className="rounded-lg border border-slate-200 bg-white overflow-hidden ws-fade-rise"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedLanes((prev) => ({ ...prev, [lane.id]: !prev[lane.id] }))
                    }
                    className="w-full flex items-center justify-between px-4 py-3 bg-slate-50/70 hover:bg-slate-100/70 transition-colors border-b border-slate-200/80 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      )}
                      <UserAvatar src={lane.avatar} name={lane.name} size="sm" />
                      <div>
                        <span className="text-xs font-semibold text-slate-900">{lane.name}</span>
                        <span className="text-[11px] text-slate-500 ml-2">{lane.title}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-xs tabular-nums">
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700 font-medium">
                        {lane.tasks.length} {lane.tasks.length === 1 ? 'task' : 'tasks'}
                      </span>
                      <span className="text-slate-600 font-medium">{lane.totalHours}h queued</span>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="p-3.5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 bg-slate-50/30">
                      {lane.tasks.map((task, idx) => renderTaskCard(task, idx, true))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* VIEW 3: Classic 5-Column Board (Refined & Broken-Avatar-Free) */}
      {viewMode === 'kanban' && (
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3.5 overflow-x-auto pb-4">
          {COLUMNS.map((col) => {
            const colTasks = baseFilteredTasks.filter((t) => t.status === col.id);

            return (
              <div
                key={col.id}
                className="flex flex-col rounded-lg bg-slate-50 border border-slate-200 min-w-[250px] h-[680px]"
              >
                <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-200 bg-white rounded-t-lg">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 rounded-full ${col.dotColor}`} />
                    <span className="font-semibold text-xs text-slate-800">{col.label}</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[11px] font-medium text-slate-600 tabular-nums">
                    {colTasks.length}
                  </span>
                </div>

                <div className="flex-1 p-2 space-y-2.5 overflow-y-auto">
                  {colTasks.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-400">No tasks</div>
                  ) : (
                    colTasks.map((task, idx) => renderTaskCard(task, idx, true))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 4: Compact Tabular List View */}
      {viewMode === 'list' && (
        <Card className="border-slate-200 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs min-w-[780px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                <th className="px-4 py-2.5">Key</th>
                <th className="px-4 py-2.5">Title</th>
                <th className="px-4 py-2.5">Assignee</th>
                <th className="px-4 py-2.5">Priority</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Progress</th>
                <th className="px-4 py-2.5">Hours</th>
                <th className="px-4 py-2.5">Due Date</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTasks.map((task, idx) => {
                const prog = computeProgress(task);
                const stageMeta = getStageMeta(task);
                const fullName = task.assignee
                  ? `${task.assignee.firstName} ${task.assignee.lastName || ''}`.trim()
                  : '';
                return (
                  <tr
                    key={task._id}
                    onClick={() => router.push(`/dashboard/tasks/${task._id}`)}
                    style={{ animationDelay: `${Math.min(idx * 20, 180)}ms` }}
                    className="hover:bg-slate-50/70 transition-colors cursor-pointer group ws-fade-rise"
                  >
                    <td className="px-4 py-3 font-mono font-medium text-slate-600">{task.key}</td>
                    <td className="px-4 py-3 max-w-xs group-hover:text-blue-700 transition-colors">
                      <div className="font-medium text-slate-900 truncate">{task.title}</div>
                      {task.description && (
                        <div className="text-[11px] text-slate-500 truncate" title={task.description}>
                          {task.description}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {task.assignee ? (
                        <div className="flex items-center gap-2">
                          <UserAvatar src={task.assignee.avatar} name={fullName} size="xs" />
                          <span className="font-medium text-slate-800">{fullName}</span>
                        </div>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSmartAssignTask(task);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 px-2 py-0.5 rounded border border-slate-200"
                        >
                          <Sliders className="h-3 w-3" />
                          Assign
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3">{getPriorityBadge(task.priority)}</td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <select
                        value={task.status}
                        onChange={(e) => handleStatusChange(task._id, e.target.value as TaskStatus)}
                        className="text-[11px] bg-slate-50 border border-slate-200 rounded px-2 py-1 text-slate-700 font-medium"
                      >
                        <option value="todo">To Do</option>
                        <option value="in_progress">In Progress</option>
                        <option value="under_review">Under Review</option>
                        <option value="blocked">Blocked</option>
                        <option value="completed">Completed</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <div className="w-32 space-y-1">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full ws-bar-fill ${getProgressBarTone(task.status)}`}
                              style={{ width: `${prog}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-medium text-slate-700 tabular-nums">{prog}%</span>
                        </div>
                        {stageMeta.totalStages > 0 && (
                          <p className="text-[10px] text-slate-500 truncate">
                            <span className="font-semibold text-emerald-700">{stageMeta.completedStages}/{stageMeta.totalStages} Done</span>
                            {' · '}
                            <span className="font-semibold text-amber-700">{stageMeta.pendingStages} Pending</span>
                          </p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">
                      {task.estimatedHours}h / {task.actualHours || 0}h
                    </td>
                    <td className="px-4 py-3 text-slate-500 tabular-nums">
                      {new Date(task.dueDate).toISOString().split('T')[0]}
                    </td>
                    <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSmartAssignTask(task)}
                          className="text-xs text-slate-600 hover:text-slate-900 hover:underline font-medium cursor-pointer"
                        >
                          Reassign
                        </button>
                        {canEditOrDeleteTask && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingTask(task)}
                              title={`Edit ${task.key}`}
                              className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingTask(task)}
                              title={`Delete ${task.key}`}
                              className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}

      {/* Smart Assign Modal */}
      <SmartAssignModal
        task={smartAssignTask}
        open={!!smartAssignTask}
        onOpenChange={(open) => !open && setSmartAssignTask(null)}
        onAssignmentSuccess={(updatedTask) => {
          setTasks((prev) =>
            prev.map((t) => (t._id === updatedTask._id ? { ...t, ...updatedTask } : t))
          );
          setSmartAssignTask(null);
        }}
      />

      {/* Edit Task Modal */}
      <EditTaskModal
        task={editingTask}
        open={!!editingTask}
        onOpenChange={(open) => !open && setEditingTask(null)}
        onTaskUpdated={(updatedTask) => {
          setTasks((prev) =>
            prev.map((t) => (t._id === updatedTask._id ? { ...t, ...updatedTask } : t))
          );
          setEditingTask(null);
        }}
      />

      {/* Delete Task Confirmation */}
      <DeleteTaskDialog
        task={deletingTask}
        open={!!deletingTask}
        onOpenChange={(open) => !open && setDeletingTask(null)}
        onTaskDeleted={(deletedId) => {
          setTasks((prev) => prev.filter((t) => t._id !== deletedId));
          setDeletingTask(null);
        }}
      />
    </div>
  );
};
