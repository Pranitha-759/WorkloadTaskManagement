'use client';

import React, { useState, useEffect } from 'react';
import {
  Clock,
  Calendar,
  User as UserIcon,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  History,
  MessageSquare,
  FileText,
  Send,
  Layers,
  ArrowRight,
  Shield,
  Tag,
  Circle,
  Plus,
  Trash2,
  ListChecks,
  Check,
} from 'lucide-react';
import { api } from '../../services/api';
import { Dialog, DialogHeader, DialogTitle, DialogContent, DialogDescription } from '../ui/dialog';
import { TaskStageStepper } from './TaskStageStepper';
import { StageCommentsPanel } from './StageCommentsPanel';
import { TaskAttachmentsPanel } from './TaskAttachmentsPanel';
import { useAuthStore } from '../../store/useAuthStore';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';

interface TaskDetailModalProps {
  taskId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTaskUpdated?: (updatedTask: any) => void;
  onSmartAssign?: (task: any) => void;
}

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  taskId,
  open,
  onOpenChange,
  onTaskUpdated,
  onSmartAssign,
}) => {
  const [task, setTask] = useState<any | null>(null);
  const { user } = useAuthStore();
  const canManageClearance = ['admin', 'manager', 'lead'].includes(user?.role || '');
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'history' | 'comments'>('details');
  const [newComment, setNewComment] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [updatingStageKey, setUpdatingStageKey] = useState<string | null>(null);
  const [newStageTitle, setNewStageTitle] = useState('');
  const [isAddingStage, setIsAddingStage] = useState(false);

  const fetchTaskDetails = async (id: string) => {
    try {
      setIsLoading(true);
      const res: any = await api.get(`/tasks/${id}`);
      if (res.success && res.data) {
        setTask(res.data);
      }
    } catch (err) {
      console.error('Failed to load task details', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (taskId && open) {
      fetchTaskDetails(taskId);
    } else {
      setTask(null);
      setActiveTab('details');
      setNewComment('');
      setNewStageTitle('');
    }
  }, [taskId, open]);

  const handleToggleStage = async (stage: any) => {
    if (!task) return;
    const stageKey = stage._id || String(stage.order);
    const nextStatus = stage.status === 'completed' ? 'pending' : 'completed';
    try {
      setUpdatingStageKey(stageKey);
      const res: any = await api.patch(`/tasks/${task._id}/stages/${stageKey}`, {
        status: nextStatus,
      });
      if (res.success && res.data) {
        setTask((prev: any) => ({ ...prev, ...res.data }));
        if (onTaskUpdated) onTaskUpdated(res.data);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to update stage status');
    } finally {
      setUpdatingStageKey(null);
    }
  };

  const handleAddStage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !newStageTitle.trim()) return;
    try {
      setIsAddingStage(true);
      const res: any = await api.post(`/tasks/${task._id}/stages`, {
        title: newStageTitle.trim(),
      });
      if (res.success && res.data) {
        setNewStageTitle('');
        setTask((prev: any) => ({ ...prev, ...res.data }));
        if (onTaskUpdated) onTaskUpdated(res.data);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to add stage');
    } finally {
      setIsAddingStage(false);
    }
  };

  const handleRemoveStage = async (stage: any) => {
    if (!task) return;
    const stageKey = stage._id || String(stage.order);
    try {
      setUpdatingStageKey(stageKey);
      const res: any = await api.delete(`/tasks/${task._id}/stages/${stageKey}`);
      if (res.success && res.data) {
        setTask((prev: any) => ({ ...prev, ...res.data }));
        if (onTaskUpdated) onTaskUpdated(res.data);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to remove stage');
    } finally {
      setUpdatingStageKey(null);
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    if (!task) return;
    try {
      setIsUpdatingStatus(true);
      const res: any = await api.patch(`/tasks/${task._id}`, { status: newStatus });
      if (res.success) {
        setTask((prev: any) => ({ ...prev, status: newStatus }));
        if (onTaskUpdated) onTaskUpdated(res.data);
        fetchTaskDetails(task._id); // Refresh history
      }
    } catch (err: any) {
      alert(err.message || 'Failed to update status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !newComment.trim()) return;
    try {
      setIsSubmittingComment(true);
      const res: any = await api.post(`/tasks/${task._id}/comments`, { text: newComment.trim() });
      if (res.success) {
        setNewComment('');
        fetchTaskDetails(task._id);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to post comment');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  if (!open) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl w-[95vw] max-h-[90vh] overflow-y-auto p-0">
        {isLoading || !task ? (
          <div className="flex h-80 items-center justify-center p-8">
            <div className="flex flex-col items-center gap-2">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
              <p className="text-xs text-slate-500">Loading complete task history & audit records...</p>
            </div>
          </div>
        ) : (
          <div>
            {/* Header */}
            <div className="p-6 bg-slate-50/80 border-b border-slate-200">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-semibold text-xs text-[#2563EB] bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded">
                    {task.key}
                  </span>
                  <Badge
                    variant={
                      task.priority === 'critical'
                        ? 'danger'
                        : task.priority === 'high'
                        ? 'warning'
                        : task.priority === 'medium'
                        ? 'secondary'
                        : 'outline'
                    }
                  >
                    {task.priority?.toUpperCase()} PRIORITY
                  </Badge>
                  <span className="text-xs text-slate-500 font-medium capitalize">
                    {task.status?.replace('_', ' ')}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={task.status}
                    disabled={isUpdatingStatus}
                    onChange={(e) => handleStatusChange(e.target.value)}
                    className="text-xs font-semibold bg-white border border-slate-300 rounded-lg px-2.5 py-1 text-slate-800 focus:outline-none focus:ring-2 focus:ring-secondary"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="under_review">Under Review</option>
                    <option value="blocked">Blocked</option>
                    <option value="completed">Completed</option>
                  </select>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      onOpenChange(false);
                      if (onSmartAssign) onSmartAssign(task);
                    }}
                    className="text-xs gap-1.5 text-teal-700 border-teal-200 hover:bg-teal-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Smart Assign
                  </Button>
                </div>
              </div>

              <h2 className="text-xl font-bold text-slate-900 mt-3 leading-snug">{task.title}</h2>

              {/* Full-Width Horizontal Stage Stepper Line (Ticks & Dots) */}
              <div className="mt-4 space-y-2.5">
                <div className="flex flex-wrap justify-between items-center gap-2 text-xs font-medium text-slate-600">
                  <span className="flex items-center gap-2">
                    <span>Execution Stages</span>
                    {task.stageSummary && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-200/70 text-slate-800">
                        {task.stageSummary.completedStages}/{task.stageSummary.totalStages} Done &bull;{' '}
                        {task.stageSummary.pendingStages} Pending
                      </span>
                    )}
                  </span>
                  <span className="font-bold text-slate-900">{task.progress ?? (task.status === 'completed' ? 100 : 0)}%</span>
                </div>

                <TaskStageStepper
                  stages={task.stages || []}
                  variant="full"
                  updatingStageKey={updatingStageKey}
                  onStageClick={handleToggleStage}
                />
              </div>

              {/* Tabs Bar */}
              <div className="flex items-center gap-1 mt-6 border-b border-slate-200 -mb-6">
                <button
                  onClick={() => setActiveTab('details')}
                  className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-all ${
                    activeTab === 'details'
                      ? 'border-secondary text-secondary bg-white rounded-t-lg'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  Task Details
                </button>
                <button
                  onClick={() => setActiveTab('history')}
                  className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-all ${
                    activeTab === 'history'
                      ? 'border-secondary text-secondary bg-white rounded-t-lg'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  Complete Task History ({task.activityHistory?.length || 0})
                </button>
                <button
                  onClick={() => setActiveTab('comments')}
                  className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-all ${
                    activeTab === 'comments'
                      ? 'border-secondary text-secondary bg-white rounded-t-lg'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Discussions ({task.comments?.length || 0})
                </button>
              </div>
            </div>

            {/* Tab Contents */}
            <div className="p-6">
              {activeTab === 'details' && (
                <div className="space-y-6 text-xs text-slate-700">
                  {/* Meta Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-400">Assignee</p>
                      <p className="font-bold text-slate-900 mt-1">
                        {task.assignee ? `${task.assignee.firstName} ${task.assignee.lastName}` : 'Unassigned'}
                      </p>
                      <p className="text-[10px] text-slate-500">{task.assignee?.title || 'No role'}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-slate-400">Created By</p>
                      <p className="font-bold text-slate-900 mt-1">
                        {task.creator ? `${task.creator.firstName} ${task.creator.lastName}` : 'System Admin'}
                      </p>
                      <p className="text-[10px] text-slate-500 capitalize">{task.creator?.role || 'Admin'}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-slate-400">Planned Span</p>
                      <p className="font-bold text-slate-900 mt-1">
                        {new Date(task.startDate).toLocaleDateString([], { month: 'short', day: 'numeric' })} –{' '}
                        {new Date(task.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        Due in {Math.round((new Date(task.dueDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))} days
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-slate-400">Effort Accounting</p>
                      <p className="font-bold text-slate-900 mt-1">
                        {task.actualHours || 0}h logged / {task.estimatedHours}h est
                      </p>
                      <p className="text-[10px] text-slate-500">{task.remainingHours || 0}h remaining</p>
                    </div>
                  </div>

                  {/* Context Info */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 bg-white border border-slate-200 rounded-lg">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase">Project</span>
                      <p className="font-bold text-slate-800 mt-0.5">{task.project?.title || 'General Tasks'}</p>
                    </div>
                    <div className="p-3 bg-white border border-slate-200 rounded-lg">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase">Department</span>
                      <p className="font-bold text-slate-800 mt-0.5">{task.department?.name || 'Operations'}</p>
                    </div>
                    <div className="p-3 bg-white border border-slate-200 rounded-lg">
                      <span className="text-[10px] font-semibold text-slate-400 uppercase">Assigned Team</span>
                      <p className="font-bold text-slate-800 mt-0.5">{task.team?.name || 'General Workforce'}</p>
                    </div>
                  </div>

                  {/* Task Clearance Documents (PDF, Excel, Photos) */}
                  <TaskAttachmentsPanel
                    taskId={task._id}
                    attachments={task.attachments || []}
                    canManage={canManageClearance}
                    compact={true}
                    onTaskUpdated={(updated) => {
                      setTask((prev: any) => ({ ...prev, ...updated }));
                      if (onTaskUpdated) onTaskUpdated(updated);
                    }}
                  />

                  {/* Execution Stages Checklist (Done vs Pending) */}
                  <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ListChecks className="h-4 w-4 text-secondary" />
                        <h4 className="font-bold text-slate-900">Task Stages & Completion Checklist</h4>
                      </div>
                      {task.stageSummary && (
                        <div className="flex items-center gap-2 text-[11px] font-semibold">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {task.stageSummary.completedStages} Done
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                            {task.stageSummary.pendingStages} Pending
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="divide-y divide-slate-100">
                      {(task.stages || []).map((stage: any, idx: number) => {
                        const isDone = stage.status === 'completed';
                        const sKey = stage._id || String(stage.order);
                        const isUpdating = updatingStageKey === sKey;
                        const ownerId =
                          stage.assignee?._id || stage.assignee || task.assignee?._id || task.assignee || '';
                        const allocatedToOther =
                          user?.role === 'employee' && Boolean(ownerId) && String(ownerId) !== String(user?._id || '');
                        const ownerFirst = stage.assignee?.firstName || 'Owner';
                        return (
                          <div
                            key={sKey}
                            className={`px-4 py-2.5 transition-colors ${
                              isDone ? 'bg-emerald-50/30' : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3">
                              <button
                                type="button"
                                disabled={isUpdating || allocatedToOther || (!canManageClearance && stage.status !== 'pending')}
                                onClick={() => handleToggleStage(stage)}
                                className={`flex items-center gap-3 text-left flex-1 min-w-0 disabled:opacity-60 ${
                                  allocatedToOther || (!canManageClearance && stage.status !== 'pending')
                                    ? 'cursor-not-allowed'
                                    : 'cursor-pointer'
                                }`}
                                title={
                                  allocatedToOther
                                    ? `Assigned to ${ownerFirst} — only the allocated owner can submit`
                                    : isDone
                                    ? 'Mark stage as Pending'
                                    : 'Mark stage as Done'
                                }
                              >
                                {isDone ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                                ) : (
                                  <Circle className="h-4 w-4 text-slate-300 hover:text-secondary shrink-0" />
                                )}
                                <div className="min-w-0">
                                  <p
                                    className={`font-semibold truncate ${
                                      isDone ? 'text-slate-800' : 'text-slate-900'
                                    }`}
                                  >
                                    Stage {stage.order || idx + 1}: {stage.title}
                                  </p>
                                  {isDone ? (
                                    <p className="text-[10px] text-emerald-700">
                                      Marked Done
                                      {stage.completedBy?.firstName
                                        ? ` by ${stage.completedBy.firstName} ${stage.completedBy.lastName || ''}`
                                        : ''}
                                      {stage.completedAt
                                        ? ` on ${new Date(stage.completedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}`
                                        : ''}
                                    </p>
                                  ) : (
                                    <p className="text-[10px] text-slate-400">
                                      Click to mark complete as Done
                                    </p>
                                  )}
                                </div>
                              </button>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={isUpdating || allocatedToOther || (!canManageClearance && stage.status !== 'pending')}
                                  onClick={() => handleToggleStage(stage)}
                                  className={`px-2.5 py-1 rounded text-[11px] font-bold border transition-colors ${
                                    allocatedToOther || (!canManageClearance && stage.status !== 'pending')
                                      ? 'bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed'
                                      : isDone
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-200/70 cursor-pointer'
                                      : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 cursor-pointer'
                                  }`}
                                >
                                  {isUpdating
                                    ? 'Saving...'
                                    : isDone
                                    ? 'Done'
                                    : stage.status === 'submitted'
                                    ? canManageClearance
                                      ? 'Accept & Mark Done ✓'
                                      : 'Awaiting Acceptance'
                                    : allocatedToOther
                                    ? `Assigned to ${ownerFirst}`
                                    : canManageClearance
                                    ? 'Pending — Mark Done'
                                    : 'Submit for Acceptance'}
                                </button>
                                {canManageClearance && (task.stages?.length || 0) > 1 && (
                                  <button
                                    type="button"
                                    disabled={isUpdating}
                                    onClick={() => handleRemoveStage(stage)}
                                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                                    title="Remove stage"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <StageCommentsPanel
                              taskId={task._id}
                              stage={stage}
                              onTaskUpdated={(updatedTask) => {
                                setTask((prev: any) => ({ ...prev, ...updatedTask }));
                                if (onTaskUpdated) onTaskUpdated(updatedTask);
                              }}
                            />
                          </div>
                        );
                      })}
                    </div>

                    <form onSubmit={handleAddStage} className="p-3 bg-slate-50/70 border-t border-slate-200 flex gap-2">
                      <input
                        type="text"
                        placeholder="Add another step under this task..."
                        value={newStageTitle}
                        onChange={(e) => setNewStageTitle(e.target.value)}
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-secondary"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        variant="outline"
                        disabled={isAddingStage || !newStageTitle.trim()}
                        className="h-7 text-xs gap-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Stage
                      </Button>
                    </form>
                  </div>

                  {/* Description */}
                  <div>
                    <h4 className="font-bold text-slate-900 mb-2">Scope of Work & Specification</h4>
                    <div className="p-4 bg-slate-50/70 border border-slate-200 rounded-xl leading-relaxed whitespace-pre-wrap text-slate-800">
                      {task.description || 'No detailed scope written for this task.'}
                    </div>
                  </div>

                  {/* Required Skills */}
                  {task.requiredSkills && task.requiredSkills.length > 0 && (
                    <div>
                      <h4 className="font-bold text-slate-900 mb-2">Required Skills & Benchmark Proficiency</h4>
                      <div className="flex flex-wrap gap-2">
                        {task.requiredSkills.map((rs: any, idx: number) => (
                          <div
                            key={idx}
                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800"
                          >
                            <Tag className="h-3 w-3 text-secondary" />
                            <span>{rs.skillId?.name || 'Skill'}</span>
                            <span className="text-secondary font-bold">Lvl {rs.minProficiency}/5</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'history' && (
                <div className="space-y-6">
                  {/* Assignment Rebalancing History */}
                  {task.assignmentHistory && task.assignmentHistory.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5 text-teal-600" />
                        Assignment Decisions & Recommendation Scores
                      </h4>
                      <div className="space-y-2">
                        {task.assignmentHistory.map((ah: any) => (
                          <div
                            key={ah._id}
                            className="p-3 rounded-lg border border-teal-100 bg-teal-50/40 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between text-slate-600">
                              <span className="font-bold text-slate-900">
                                Assigned to {ah.newAssigneeId?.firstName} {ah.newAssigneeId?.lastName}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {new Date(ah.assignedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                              </span>
                            </div>
                            {ah.wasSmartRecommended && (
                              <div className="flex items-center gap-2 pt-1 text-[11px] text-[#172033] font-medium">
                                <span className="bg-blue-50 text-[#2563EB] border border-blue-200 px-1.5 py-0.5 rounded font-semibold text-[10px]">
                                  Match Score: {ah.recommendationScore ?? 92}/100
                                </span>
                                <span>{ah.recommendationExplanation || 'Matched 4-factor skill and capacity algorithm.'}</span>
                              </div>
                            )}
                            {ah.reason && <p className="text-[11px] text-slate-500 italic">Note: "{ah.reason}"</p>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Activity Log Audit Timeline */}
                  <div className="space-y-3">
                    <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5 text-secondary" />
                      Complete Task Audit Trail
                    </h4>

                    {task.activityHistory && task.activityHistory.length > 0 ? (
                      <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
                        {task.activityHistory.map((act: any, idx: number) => (
                          <div key={idx} className="relative text-xs">
                            <div className="absolute -left-[23px] top-1 h-3.5 w-3.5 rounded-full border-2 border-white bg-secondary shadow-xs" />
                            <div className="flex items-center justify-between text-slate-800">
                              <span className="font-bold capitalize">{act.action?.replace('_', ' ')}</span>
                              <span className="text-[10px] text-slate-400">
                                {new Date(act.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                              </span>
                            </div>
                            <p className="text-slate-600 mt-0.5">{act.details || 'Task state updated'}</p>
                            {act.performedBy && (
                              <p className="text-[10px] text-slate-400 mt-0.5">
                                By {act.performedBy.firstName} {act.performedBy.lastName}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 italic">No activity log records recorded yet.</p>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'comments' && (
                <div className="space-y-4">
                  {/* Comments Thread */}
                  <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                    {task.comments && task.comments.length > 0 ? (
                      task.comments.map((c: any, idx: number) => (
                        <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900">
                              {c.userId?.firstName} {c.userId?.lastName || 'Team Member'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(c.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                            </span>
                          </div>
                          <p className="text-slate-700 leading-relaxed">{c.text}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-slate-400 italic text-center py-6">
                        No team discussions on this task yet. Add a note below!
                      </p>
                    )}
                  </div>

                  {/* Add Comment Input */}
                  <form onSubmit={handleAddComment} className="pt-3 border-t border-slate-200 flex gap-2">
                    <input
                      type="text"
                      placeholder="Type a team update or comment on this task..."
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-secondary"
                    />
                    <Button
                      type="submit"
                      variant="default"
                      disabled={isSubmittingComment || !newComment.trim()}
                      className="gap-1.5 text-xs shadow-xs"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Post
                    </Button>
                  </form>
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
