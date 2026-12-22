'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Image as ImageIcon,
  ListChecks,
  Loader2,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api } from '../../../../services/api';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Card } from '../../../../components/ui/card';
import { UserAvatar } from '../../../../components/ui/UserAvatar';
import { TaskStageStepper, getStagePalette } from '../../../../components/tasks/TaskStageStepper';
import { StageCommentsPanel } from '../../../../components/tasks/StageCommentsPanel';
import { TaskAttachmentsPanel } from '../../../../components/tasks/TaskAttachmentsPanel';
import { SmartAssignModal } from '../../../../components/smart-assign/SmartAssignModal';
import { EditTaskModal, DeleteTaskDialog } from '../../../../components/tasks/EditTaskModal';
import { useAuthStore } from '../../../../store/useAuthStore';

export default function TaskDetailPage() {
  const params = useParams();
  const router = useRouter();
  const taskId = String(params?.id || '');
  const { user } = useAuthStore();
  const canManageClearance = ['admin', 'manager', 'lead'].includes(user?.role || '');
  const canApproveFinalTask = ['admin', 'manager'].includes(user?.role || '');

  const [task, setTask] = useState<any | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'history' | 'comments'>('overview');

  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [updatingStageKey, setUpdatingStageKey] = useState<string | null>(null);
  const [newStageTitle, setNewStageTitle] = useState('');
  const [newStageRole, setNewStageRole] = useState('Contributor');
  const [newStageAssignee, setNewStageAssignee] = useState('');
  const [isAddingStage, setIsAddingStage] = useState(false);

  const [newComment, setNewComment] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [isSmartAssignOpen, setIsSmartAssignOpen] = useState(false);
  const [isEditTaskOpen, setIsEditTaskOpen] = useState(false);
  const [isDeleteTaskOpen, setIsDeleteTaskOpen] = useState(false);

  // Stage deliverable upload & submission modal state (for Employees & Team Leads)
  const [submitModalStage, setSubmitModalStage] = useState<any | null>(null);
  const [submitFile, setSubmitFile] = useState<{
    name: string;
    url: string;
    mimeType?: string;
    fileType: 'pdf' | 'excel' | 'image' | 'other';
    size: number;
  } | null>(null);
  const [submitNote, setSubmitNote] = useState('');
  const [submitHours, setSubmitHours] = useState('');
  const [submitRecipientId, setSubmitRecipientId] = useState('');
  const [submitSendToChat, setSubmitSendToChat] = useState(true);
  const [submitWorkError, setSubmitWorkError] = useState('');
  const [isSubmittingWork, setIsSubmittingWork] = useState(false);

  // Stage-level View Submitted Details toggle & preview modal
  const [expandedSubmittedStages, setExpandedSubmittedStages] = useState<Record<string, boolean>>({});
  const [stagePreview, setStagePreview] = useState<{
    name: string;
    type: 'pdf' | 'image';
    viewUrl: string;
    downloadUrl: string;
    revoke: boolean;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (stagePreview?.revoke && stagePreview.viewUrl) {
        URL.revokeObjectURL(stagePreview.viewUrl);
      }
    };
  }, [stagePreview]);

  const openStageSubmittedPreview = (att: any) => {
    if (!att?.url) return;
    const isPdf = att.fileType === 'pdf' || String(att.name || '').toLowerCase().endsWith('.pdf');
    let viewUrl = att.url;
    let revoke = false;
    if (att.url.startsWith('data:')) {
      const [header, b64] = att.url.split(',');
      if (b64) {
        const mimeMatch = header.match(/data:([^;]+);base64/i);
        const mime = mimeMatch?.[1] || (isPdf ? 'application/pdf' : att.mimeType || 'image/png');
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        viewUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
        revoke = true;
      }
    }
    setStagePreview({
      name: att.name || 'Submitted File',
      type: isPdf ? 'pdf' : 'image',
      viewUrl,
      downloadUrl: att.url,
      revoke,
    });
  };

  const loadData = async () => {
    if (!taskId) return;
    try {
      setIsLoading(true);
      const usersEndpoint = ['manager', 'lead'].includes(user?.role || '') ? '/users?scope=team' : '/users';
      const [taskRes, usersRes]: any = await Promise.all([
        api.get(`/tasks/${taskId}`),
        api.get(usersEndpoint).catch(() => ({ success: false, data: [] })),
      ]);
      if (taskRes.success && taskRes.data) {
        setTask(taskRes.data);
      } else {
        setError(taskRes.message || 'Task not found');
      }
      if (usersRes?.success && Array.isArray(usersRes.data)) {
        setUsers(usersRes.data);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load task');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [taskId]);

  const handleStatusChange = async (newStatus: string) => {
    if (!task) return;
    try {
      setIsUpdatingStatus(true);
      const res: any = await api.patch(`/tasks/${task._id}`, { status: newStatus });
      if (res.success && res.data) {
        setTask((prev: any) => ({ ...prev, ...res.data }));
      }
    } catch (err: any) {
      alert(err.message || 'Failed to update status');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const openSubmitStageModal = (stage: any) => {
    setSubmitModalStage(stage);
    setSubmitFile(null);
    setSubmitNote('');
    setSubmitHours('');
    setSubmitWorkError('');
    setSubmitSendToChat(true);
    const defaultRec =
      orderedStages[0]?.assignee?._id ||
      task?.creator?._id ||
      '';
    setSubmitRecipientId(defaultRec);
  };

  const handleSubmitFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setSubmitWorkError('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setSubmitWorkError(`"${file.name}" exceeds the 10 MB per-file upload limit.`);
      return;
    }
    const lowerName = file.name.toLowerCase();
    const lowerMime = (file.type || '').toLowerCase();
    let fileType: 'pdf' | 'excel' | 'image' | 'other' = 'other';
    if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf')) fileType = 'pdf';
    else if (
      lowerMime.includes('spreadsheet') ||
      lowerMime.includes('excel') ||
      lowerMime.includes('csv') ||
      /\.(xlsx|xls|csv)$/i.test(lowerName)
    ) {
      fileType = 'excel';
    } else if (lowerMime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(lowerName)) {
      fileType = 'image';
    }

    const reader = new FileReader();
    reader.onload = () => {
      setSubmitFile({
        name: file.name,
        url: String(reader.result || ''),
        mimeType: file.type || 'application/octet-stream',
        fileType,
        size: file.size,
      });
    };
    reader.onerror = () => setSubmitWorkError(`Failed to read ${file.name}`);
    reader.readAsDataURL(file);
  };

  const handleConfirmStageWorkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !submitModalStage || isSubmittingWork) return;
    setSubmitWorkError('');

    const parsedHours = submitHours.trim() ? Number(submitHours.trim()) : undefined;
    if (
      parsedHours !== undefined &&
      (!Number.isFinite(parsedHours) || parsedHours < 0.25 || parsedHours > 24)
    ) {
      setSubmitWorkError('Hours Spent must be between 0.25 and 24 hours (or leave blank).');
      return;
    }

    setIsSubmittingWork(true);
    try {
      const stageKey = submitModalStage._id || String(submitModalStage.order);
      const res: any = await api.post(
        `/tasks/${task._id}/submit-work`,
        {
          ...(submitFile ? { attachment: submitFile } : {}),
          stageId: stageKey,
          markStageDone: true,
          recipientId: submitRecipientId || undefined,
          sendToChat: submitSendToChat,
          note: submitNote.trim(),
          ...(parsedHours !== undefined ? { hoursLogged: parsedHours } : {}),
        },
        { timeoutMs: 45000 }
      );
      if (res?.success && res.data) {
        setTask((prev: any) => ({ ...prev, ...res.data }));
        setSubmitModalStage(null);
        window.dispatchEvent(new Event('worksphere:refresh'));
        window.dispatchEvent(new Event('worksphere:chat-unread'));
      } else {
        setSubmitWorkError(res?.message || 'Could not submit stage work.');
      }
    } catch (err: any) {
      setSubmitWorkError(err?.message || 'Failed to submit stage work.');
    } finally {
      setIsSubmittingWork(false);
    }
  };

  const isStageAllocatedToOtherEmployee = (stage: any) => {
    if (user?.role !== 'employee') return false;
    const ownerId =
      stage?.assignee?._id ||
      stage?.assignee ||
      task?.assignee?._id ||
      task?.assignee ||
      '';
    return Boolean(ownerId) && String(ownerId) !== String(user?._id || '');
  };

  const handleToggleStage = async (stage: any, explicitStatus?: 'pending' | 'submitted' | 'completed') => {
    if (!task) return;
    if (isStageAllocatedToOtherEmployee(stage)) {
      return;
    }
    if (
      !explicitStatus &&
      stage.status === 'pending' &&
      ['employee', 'lead', 'visitor'].includes(user?.role || '')
    ) {
      openSubmitStageModal(stage);
      return;
    }
    const stageKey = stage._id || String(stage.order);
    const nextStatus = explicitStatus || (stage.status === 'completed' ? 'pending' : 'completed');
    try {
      setUpdatingStageKey(stageKey);
      const res: any = await api.patch(`/tasks/${task._id}/stages/${stageKey}`, { status: nextStatus });
      if (res.success && res.data) {
        setTask((prev: any) => ({ ...prev, ...res.data }));
        window.dispatchEvent(new Event('worksphere:refresh'));
      }
    } catch (err: any) {
      alert(err.message || 'Failed to update stage');
    } finally {
      setUpdatingStageKey(null);
    }
  };

  const handleAssignStageStakeholder = async (stage: any, assigneeId: string) => {
    if (!task) return;
    const stageKey = stage._id || String(stage.order);
    try {
      setUpdatingStageKey(stageKey);
      const res: any = await api.patch(`/tasks/${task._id}/stages/${stageKey}`, {
        assignee: assigneeId || null,
      });
      if (res.success && res.data) {
        setTask((prev: any) => ({ ...prev, ...res.data }));
      }
    } catch (err: any) {
      alert(err.message || 'Failed to update stage stakeholder');
    } finally {
      setUpdatingStageKey(null);
    }
  };

  const handleUpdateStageRole = async (stage: any, stakeholderRole: string) => {
    if (!task) return;
    const stageKey = stage._id || String(stage.order);
    try {
      setUpdatingStageKey(stageKey);
      const res: any = await api.patch(`/tasks/${task._id}/stages/${stageKey}`, {
        stakeholderRole,
      });
      if (res.success && res.data) {
        setTask((prev: any) => ({ ...prev, ...res.data }));
      }
    } catch (err: any) {
      alert(err.message || 'Failed to update stage role');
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
        stakeholderRole: newStageRole.trim() || 'Contributor',
        assignee: newStageAssignee || null,
      });
      if (res.success && res.data) {
        setNewStageTitle('');
        setNewStageAssignee('');
        setTask((prev: any) => ({ ...prev, ...res.data }));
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
      }
    } catch (err: any) {
      alert(err.message || 'Failed to remove stage');
    } finally {
      setUpdatingStageKey(null);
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
        loadData();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to post comment');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
      </div>
    );
  }

  if (error || !task) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" onClick={() => router.push('/dashboard/tasks')}>
          <ArrowLeft className="h-4 w-4 mr-1.5" />
          Back to Task Workspace
        </Button>
        <Card className="p-8 text-center text-sm text-red-600">{error || 'Task not found'}</Card>
      </div>
    );
  }

  const orderedStages = [...(task.stages || [])].sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
  const distinctStakeholders = Array.from(
    new Map(
      orderedStages
        .filter((s: any) => s.assignee?._id)
        .map((s: any) => [s.assignee._id, { user: s.assignee, role: s.stakeholderRole }])
    ).values()
  );

  return (
    <div className="space-y-6 pb-10">
      {/* Breadcrumb & Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.back()}
            className="text-xs gap-1.5"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Button>
          <span className="font-mono font-bold text-xs text-slate-700 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-md">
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
        </div>

        <div className="flex items-center gap-2">
          {canManageClearance ? (
            <select
              value={task.status}
              disabled={isUpdatingStatus}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="text-xs font-semibold bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-secondary"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="under_review">Under Review</option>
              <option value="blocked">Blocked</option>
              <option value="completed" disabled={!canApproveFinalTask}>
                {canApproveFinalTask ? 'Completed (Approved)' : 'Completed (Manager Approval Only)'}
              </option>
            </select>
          ) : (
            <span className="text-xs font-semibold capitalize px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
              Status: {String(task.status || 'todo').replace('_', ' ')}
            </span>
          )}

          {canApproveFinalTask && task.status === 'under_review' && (
            <Button
              size="sm"
              variant="default"
              disabled={isUpdatingStatus}
              onClick={() => handleStatusChange('completed')}
              className="text-xs gap-1.5 bg-[#16A34A] hover:bg-[#15803D] text-white"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Approve &amp; Finalize
            </Button>
          )}

          {canManageClearance && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIsSmartAssignOpen(true)}
              className="text-xs gap-1.5 text-teal-700 border-teal-200 hover:bg-teal-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Smart Assign Lead
            </Button>
          )}

          {canApproveFinalTask && (
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsEditTaskOpen(true)}
                className="text-xs gap-1.5 text-blue-700 border-blue-200 hover:bg-blue-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Task
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => setIsDeleteTaskOpen(true)}
                className="text-xs gap-1.5"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Task
              </Button>
            </>
          )}

          <a
            href={`/dashboard/tasks/${task._id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50"
            title="Open in new browser tab"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Hero Title + Full-Width Multi-Color Stage Stepper */}
      <Card className="p-6 border-slate-200 bg-white space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">{task.title}</h1>
            <p className="text-xs text-slate-500">
              {task.project?.title || 'General Project'} &bull; {task.department?.name || 'Operations'} &bull;{' '}
              {task.estimatedHours}h est ({task.actualHours || 0}h logged, {task.remainingHours || 0}h remaining)
            </p>
            {task.description && (
              <p className="text-xs text-slate-600 leading-relaxed pt-1">{task.description}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {task.stageSummary && (
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                {task.stageSummary.completedStages}/{task.stageSummary.totalStages} Done &bull;{' '}
                {task.stageSummary.pendingStages} Pending ({task.progress ?? 0}%)
              </span>
            )}
          </div>
        </div>

        {/* Full-Width Horizontal Milestone Line + Overall Completion Progress Bar */}
        <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200 space-y-3">
          {task.stageSummary && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Overall Work Progress ({task.stageSummary.completedStages}/{task.stageSummary.totalStages} stages accepted)
                </span>
                <span className={`font-bold tabular-nums ${(task.progress ?? 0) === 100 ? 'text-emerald-600' : 'text-[#2563EB]'}`}>
                  {task.progress ?? 0}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    (task.progress ?? 0) === 100 ? 'bg-emerald-500' : 'bg-[#2563EB]'
                  }`}
                  style={{ width: `${Math.min(100, task.progress ?? 0)}%` }}
                />
              </div>
            </div>
          )}

          <TaskStageStepper
            stages={orderedStages}
            variant="full"
            updatingStageKey={updatingStageKey}
            onStageClick={handleToggleStage}
          />

          {task.stageSummary && (
            <div className="mt-4 pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                {task.stageSummary.lastCompletedStage ? (
                  <>
                    Completed up to:{' '}
                    <strong className="text-slate-900">{task.stageSummary.lastCompletedStage}</strong>
                  </>
                ) : (
                  'No stage marked Done yet'
                )}
              </span>
              {task.stageSummary.pendingStages > 0 && task.stageSummary.nextPendingStage && (
                <span>
                  Currently active pending stage:{' '}
                  <strong className="text-amber-700">{task.stageSummary.nextPendingStage}</strong>
                </span>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Task Clearance Documents (PDF, Excel, Photos) */}
      <TaskAttachmentsPanel
        taskId={task._id}
        taskKey={task.key}
        attachments={task.attachments || []}
        stages={orderedStages}
        users={users}
        defaultRecipientId={orderedStages[0]?.assignee?._id || task.creator?._id}
        canManage={canManageClearance}
        canUpload={true}
        onTaskUpdated={(updated) => setTask((prev: any) => ({ ...prev, ...updated }))}
      />

      {/* Stage Stakeholders Assignment Matrix */}
      <Card className="border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-secondary" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Stage-by-Stage Execution & Stakeholder Ownership
              </h2>
              <p className="text-[11px] text-slate-500">
                Assign distinct team members/stakeholders (Product, Developer, QA, Reviewer) for each stage and track completion.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Users className="h-3.5 w-3.5 text-slate-500" />
            <span className="text-slate-700">{distinctStakeholders.length || 1} Stakeholder(s)</span>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {orderedStages.map((stage: any, idx: number) => {
            const isDone = stage.status === 'completed';
            const isSubmitted = stage.status === 'submitted';
            const sKey = stage._id || String(stage.order);
            const isUpdating = updatingStageKey === sKey;
            const palette = getStagePalette(idx);
            const ownerName = stage.assignee?.firstName
              ? `${stage.assignee.firstName} ${stage.assignee.lastName || ''}`.trim()
              : '';
            const submitterName = stage.submittedBy?.firstName
              ? `${stage.submittedBy.firstName} ${stage.submittedBy.lastName || ''}`.trim()
              : '';

            const isApprovalStage =
              /review|sign-off|approval/i.test(stage.title || '') ||
              (orderedStages.length >= 2 && idx === orderedStages.length - 1);
            const blockingPrevStage =
              idx > 0 ? orderedStages.slice(0, idx).find((s: any) => s.status !== 'completed') : null;
            const isLeadSubmission = stage.submittedRole === 'lead';
            const canApproveSubmission =
              canApproveFinalTask || (user?.role === 'lead' && !isLeadSubmission && !isApprovalStage);
            const allocatedToOther = isStageAllocatedToOtherEmployee(stage);
            const ownerFirstName = stage.assignee?.firstName || (ownerName ? ownerName.split(' ')[0] : '');
            const lockedForApproval =
              !isDone &&
              ((isApprovalStage && !canApproveFinalTask) ||
                (isSubmitted && !canApproveSubmission) ||
                allocatedToOther ||
                Boolean(blockingPrevStage));

            return (
              <div
                key={sKey}
                className="px-5 py-3 hover:bg-slate-50/70 transition-colors"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start md:items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      disabled={isUpdating || lockedForApproval || (isDone && !canManageClearance)}
                      onClick={() => handleToggleStage(stage)}
                      className={`mt-0.5 md:mt-0 shrink-0 ${
                        lockedForApproval || (isDone && !canManageClearance)
                          ? 'cursor-not-allowed opacity-60'
                          : 'cursor-pointer'
                      }`}
                      title={
                        blockingPrevStage
                          ? `Complete & accept Stage ${blockingPrevStage.order} ("${blockingPrevStage.title}") first`
                          : allocatedToOther
                          ? `Only ${ownerName || 'the allocated stage owner'} can submit work for this stage`
                          : lockedForApproval
                          ? isLeadSubmission
                            ? 'Requires Manager approval'
                            : 'Only a Manager or Admin can grant approval'
                          : isDone
                          ? canManageClearance
                            ? 'Accepted & Marked Done ✓ (click to reopen)'
                            : 'Accepted & Marked Done ✓'
                          : isSubmitted
                          ? 'Accept & auto-mark stage Done ✓'
                          : user?.role === 'employee' || user?.role === 'visitor'
                          ? 'Submit work for Team Lead / Manager acceptance'
                          : user?.role === 'lead'
                          ? 'Submit for Manager approval'
                          : 'Approve & Mark Done ✓'
                      }
                    >
                      {isDone ? (
                        <CheckCircle2 className={`h-5 w-5 ${palette.text}`} />
                      ) : isSubmitted ? (
                        <Clock className="h-5 w-5 text-blue-600" />
                      ) : (
                        <Circle className="h-5 w-5 text-amber-500 hover:text-amber-600" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${palette.badgeBg}`}
                        >
                          Stage {stage.order || idx + 1}
                        </span>
                        <span className="text-sm font-semibold text-slate-900">{stage.title}</span>
                        {canManageClearance ? (
                          <input
                            type="text"
                            defaultValue={stage.stakeholderRole || 'Contributor'}
                            onBlur={(e) => {
                              const val = e.target.value.trim();
                              if (val && val !== (stage.stakeholderRole || 'Contributor')) {
                                handleUpdateStageRole(stage, val);
                              }
                            }}
                            className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 w-32 focus:outline-none focus:ring-1 focus:ring-secondary"
                            title="Stage stakeholder role (blur to save)"
                          />
                        ) : (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700">
                            {stage.stakeholderRole || 'Contributor'}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {isDone ? (
                          <span className={`inline-flex items-center gap-1 font-medium ${palette.text}`}>
                            <CheckCircle2 className="h-3 w-3" />
                            Done &amp; Accepted
                            {stage.completedBy?.firstName
                              ? ` by ${stage.completedBy.firstName} ${stage.completedBy.lastName || ''}`
                              : ''}
                            {stage.completedAt
                              ? ` on ${new Date(stage.completedAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}`
                              : ''}
                          </span>
                        ) : isSubmitted ? (
                          <span className="inline-flex items-center gap-1 text-blue-700 font-medium">
                            <Clock className="h-3 w-3" />
                            Submitted{submitterName ? ` by ${submitterName}` : ''} &mdash;{' '}
                            {isLeadSubmission ? 'Awaiting Manager Approval' : 'Awaiting Team Lead / Manager Acceptance'}
                          </span>
                        ) : blockingPrevStage ? (
                          <span className="text-slate-400 font-medium">
                            Locked until Stage {blockingPrevStage.order} ({blockingPrevStage.title}) is accepted &amp; Done
                          </span>
                        ) : (
                          <span className="text-amber-700 font-medium">Pending completion</span>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Per-Stage Stakeholder Picker (Managers/Leads) or Read-Only Owner (Employees) + Submission/Approval Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canManageClearance ? (
                      <div className="flex items-center gap-1.5">
                        {ownerName && (
                          <UserAvatar src={stage.assignee?.avatar} name={ownerName} size="xs" />
                        )}
                        <select
                          value={stage.assignee?._id || stage.assignee || ''}
                          disabled={isUpdating}
                          onChange={(e) => handleAssignStageStakeholder(stage, e.target.value)}
                          className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-secondary min-w-[165px]"
                          title="Assign Stakeholder / Owner for this stage"
                        >
                          <option value="">Unassigned Stakeholder</option>
                          {users.map((u) => {
                            const roleText =
                              u.role === 'lead'
                                ? 'Team Lead'
                                : u.role === 'manager'
                                ? 'Manager'
                                : u.role === 'admin'
                                ? 'Admin'
                                : 'Employee';
                            return (
                              <option key={u._id} value={u._id}>
                                {u.firstName} {u.lastName} ({roleText})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700">
                        {ownerName && (
                          <UserAvatar src={stage.assignee?.avatar} name={ownerName} size="xs" />
                        )}
                        <span>
                          {ownerName
                            ? `${ownerName}${stage.assignee?.role ? ` (${stage.assignee.role})` : ''}`
                            : 'Unassigned'}
                        </span>
                      </div>
                    )}

                    {isSubmitted && canApproveSubmission && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleToggleStage(stage, 'pending')}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 cursor-pointer"
                        title="Send back to assignee for revisions"
                      >
                        Return
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isUpdating || lockedForApproval || (isDone && !canManageClearance)}
                      onClick={() => handleToggleStage(stage)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        lockedForApproval || (isDone && !canManageClearance)
                          ? 'bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed'
                          : isDone
                          ? `${palette.badgeBg} cursor-pointer`
                          : isSubmitted
                          ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700 cursor-pointer'
                          : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 cursor-pointer'
                      }`}
                    >
                      {isDone && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {isUpdating
                        ? 'Saving...'
                        : blockingPrevStage
                        ? `Stage ${blockingPrevStage.order} First`
                        : isSubmitted
                        ? canApproveSubmission
                          ? 'Accept & Mark Done ✓'
                          : isLeadSubmission
                          ? 'Pending Manager'
                          : 'Awaiting Acceptance'
                        : allocatedToOther
                        ? `Assigned to ${ownerFirstName || 'Owner'}`
                        : lockedForApproval
                        ? 'Manager Approval Req.'
                        : isDone
                        ? isApprovalStage
                          ? 'Approved ✓'
                          : 'Done ✓'
                        : isApprovalStage
                        ? 'Approve & Sign Off ✓'
                        : user?.role === 'employee' || user?.role === 'visitor'
                        ? 'Upload & Submit Work'
                        : user?.role === 'lead'
                        ? 'Submit to Manager'
                        : 'Mark Done ✓'}
                    </button>

                    {canManageClearance && orderedStages.length > 1 && (
                      <button
                        type="button"
                        disabled={isUpdating}
                        onClick={() => handleRemoveStage(stage)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                        title="Remove stage"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* View Submitted Work Details Inside This Stage Only */}
                {(isSubmitted || stage.submittedBy || stage.submittedAt || stage.submissionNote || stage.submittedAttachment) && (() => {
                  const isExpanded =
                    expandedSubmittedStages[sKey] !== undefined
                      ? expandedSubmittedStages[sKey]
                      : isSubmitted;
                  const att = stage.submittedAttachment;
                  const isPdfOrImg =
                    att &&
                    (att.fileType === 'pdf' ||
                      att.fileType === 'image' ||
                      /\.(pdf|png|jpe?g|webp|gif)$/i.test(att.name || ''));

                  return (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSubmittedStages((prev) => ({
                            ...prev,
                            [sKey]: !isExpanded,
                          }))
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-blue-200 bg-blue-50/70 hover:bg-blue-100/80 text-[11px] font-semibold text-[#1D4ED8] transition-colors cursor-pointer"
                      >
                        <Eye className="h-3 w-3" />
                        <span>{isExpanded ? 'Hide Submitted Details' : 'View Submitted Details'}</span>
                        {att?.name && (
                          <span className="text-[10px] font-normal text-blue-700/80 truncate max-w-[160px]">
                            &bull; {att.name}
                          </span>
                        )}
                      </button>

                      {isExpanded && (
                        <div className="mt-2 rounded-lg border border-blue-200/80 bg-[#F8FAFF] p-3 text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <span className="font-semibold text-slate-800">
                              Submitted by:{' '}
                              <span className="text-[#1D4ED8]">
                                {submitterName || stage.assignee?.firstName
                                  ? submitterName || `${stage.assignee.firstName} ${stage.assignee.lastName || ''}`.trim()
                                  : 'Team Member'}
                              </span>{' '}
                              ({stage.submittedRole === 'lead' ? 'Team Lead' : 'Employee'})
                            </span>
                            {stage.submittedAt && (
                              <span className="text-slate-500">
                                {new Date(stage.submittedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                              </span>
                            )}
                          </div>

                          {stage.submissionNote && (
                            <div className="rounded border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700">
                              <span className="font-semibold text-slate-900">Submission Note: </span>
                              {stage.submissionNote}
                            </div>
                          )}

                          {att?.name && (
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2.5 py-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {att.fileType === 'pdf' ? (
                                  <FileText className="h-4 w-4 text-rose-600 shrink-0" />
                                ) : att.fileType === 'excel' ? (
                                  <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                                ) : (
                                  <ImageIcon className="h-4 w-4 text-blue-600 shrink-0" />
                                )}
                                <span className="text-xs font-medium text-slate-900 truncate">{att.name}</span>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {isPdfOrImg && att.url && (
                                  <button
                                    type="button"
                                    onClick={() => openStageSubmittedPreview(att)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-medium text-slate-700 cursor-pointer"
                                  >
                                    <Eye className="h-3 w-3" />
                                    View
                                  </button>
                                )}
                                {att.url && (
                                  <a
                                    href={att.url}
                                    download={att.name}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 text-[11px] font-semibold text-[#2563EB]"
                                  >
                                    <Download className="h-3 w-3" />
                                    Download
                                  </a>
                                )}
                              </div>
                            </div>
                          )}

                          {!stage.submissionNote && !att?.name && (
                            <p className="text-[11px] text-slate-500 italic">
                              Stage work marked submitted without a separate note or file attachment.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Stage-specific Comments, Delay Reasons & Image Proof */}
                <StageCommentsPanel
                  taskId={task._id}
                  stage={stage}
                  onTaskUpdated={(updatedTask) =>
                    setTask((prev: any) => ({ ...prev, ...updatedTask }))
                  }
                />
              </div>
            );
          })}
        </div>

        {/* Add Custom Stage + Stakeholder (Managers & Leads only) */}
        {canManageClearance && (
          <form onSubmit={handleAddStage} className="p-4 bg-slate-50/70 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2">
            <input
              type="text"
              placeholder="New stage name (e.g. UAT / Security Audit)..."
              value={newStageTitle}
              onChange={(e) => setNewStageTitle(e.target.value)}
              className="sm:col-span-5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-secondary"
            />
            <input
              type="text"
              placeholder="Stakeholder role (e.g. QA Lead)"
              value={newStageRole}
              onChange={(e) => setNewStageRole(e.target.value)}
              className="sm:col-span-3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-secondary"
            />
            <select
              value={newStageAssignee}
              onChange={(e) => setNewStageAssignee(e.target.value)}
              className="sm:col-span-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="">Assign owner...</option>
              {users.map((u) => {
                const roleText =
                  u.role === 'lead'
                    ? 'Team Lead'
                    : u.role === 'manager'
                    ? 'Manager'
                    : u.role === 'admin'
                    ? 'Admin'
                    : 'Employee';
                return (
                  <option key={u._id} value={u._id}>
                    {u.firstName} {u.lastName} ({roleText})
                  </option>
                );
              })}
            </select>
            <Button
              type="submit"
              size="sm"
              variant="default"
              disabled={isAddingStage || !newStageTitle.trim()}
              className="sm:col-span-2 h-8 text-xs gap-1"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Stage
            </Button>
          </form>
        )}
      </Card>

      {/* Sub-Navigation Tabs: Overview | History | Discussions */}
      <div className="flex items-center gap-1 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'overview'
              ? 'border-secondary text-secondary'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Overview & Specifications
        </button>
        <button
          onClick={() => setActiveTab('history')}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'history'
              ? 'border-secondary text-secondary'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <History className="h-3.5 w-3.5" />
          Audit History ({task.activityHistory?.length || 0})
        </button>
        <button
          onClick={() => setActiveTab('comments')}
          className={`flex items-center gap-1.5 px-4 py-2 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'comments'
              ? 'border-secondary text-secondary'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Discussions ({task.comments?.length || 0})
        </button>
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
          <Card className="lg:col-span-2 p-5 border-slate-200 bg-white space-y-4">
            <h3 className="font-bold text-sm text-slate-900">Scope of Work & Acceptance Criteria</h3>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed whitespace-pre-wrap">
              {task.description || 'No detailed specification written for this task.'}
            </div>

            {task.requiredSkills && task.requiredSkills.length > 0 && (
              <div>
                <h4 className="font-bold text-slate-900 mb-2">Required Skills</h4>
                <div className="flex flex-wrap gap-2">
                  {task.requiredSkills.map((rs: any, idx: number) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 border border-slate-200 font-semibold text-slate-800"
                    >
                      <Tag className="h-3 w-3 text-secondary" />
                      {rs.skillId?.name || 'Skill'} &bull; Lvl {rs.minProficiency}/5
                    </span>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5 border-slate-200 bg-white space-y-4">
            <h3 className="font-bold text-sm text-slate-900">Task Owner &amp; Execution</h3>
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                <div>
                  <span className="text-[10px] font-semibold text-slate-400 uppercase block">Primary Task Owner</span>
                  <span className="font-bold text-slate-900 mt-1 block">
                    {task.assignee ? `${task.assignee.firstName} ${task.assignee.lastName}` : 'Unassigned'}
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    {task.assignee?.title || 'Assign via Smart Assign'}
                  </span>
                </div>

                {task.assignee && (() => {
                  const ownerId = task.assignee?._id || task.assignee;
                  const ownerStages = (task.stages || []).filter(
                    (s: any) => (s.assignee?._id || s.assignee) === ownerId
                  );
                  return (
                    <div className="pt-2 border-t border-slate-200/80 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">Logged Effort</span>
                        <span className="font-semibold text-slate-800 tabular-nums">
                          {task.actualHours || 0}h / {task.estimatedHours || 0}h est.
                        </span>
                      </div>
                      {ownerStages.length > 0 ? (
                        <div className="space-y-1">
                          {ownerStages.map((st: any) => (
                            <div
                              key={st._id || st.order}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="text-slate-600 truncate">
                                Stage {st.order}: {st.title}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 capitalize ${
                                  st.status === 'completed'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : st.status === 'submitted'
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                                }`}
                              >
                                {st.status === 'completed'
                                  ? 'Done'
                                  : st.status === 'submitted'
                                  ? 'Submitted'
                                  : 'In Queue'}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          Work status tracked in Stages &amp; Activity History.
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-semibold text-slate-400 uppercase block">Planned Window</span>
                <span className="font-bold text-slate-900 mt-1 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {new Date(task.startDate).toLocaleDateString([], { month: 'short', day: 'numeric' })} &ndash;{' '}
                  {new Date(task.dueDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <span className="text-[10px] font-semibold text-slate-400 uppercase block">Created By</span>
                <span className="font-bold text-slate-900 mt-1 block">
                  {task.creator ? `${task.creator.firstName} ${task.creator.lastName}` : 'Administrator'}
                </span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'history' && (
        <Card className="p-5 border-slate-200 bg-white space-y-5">
          {task.assignmentHistory && task.assignmentHistory.length > 0 && (
            <div className="space-y-2.5">
              <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">Smart Assignment Decisions</h4>
              {task.assignmentHistory.map((ah: any) => (
                <div key={ah._id} className="p-3 rounded-lg border border-slate-200 bg-slate-50 text-xs">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>Assigned to {ah.newAssigneeId?.firstName} {ah.newAssigneeId?.lastName}</span>
                    <span className="text-[10px] font-normal text-slate-400">
                      {new Date(ah.assignedAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </div>
                  {ah.recommendationExplanation && (
                    <p className="text-slate-600 mt-1">{ah.recommendationExplanation}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-3">
            <h4 className="font-bold text-xs text-slate-900 uppercase tracking-wider">Stage & Activity Audit Trail</h4>
            <div className="relative pl-6 space-y-4 before:absolute before:left-2 before:top-2 before:bottom-2 before:w-0.5 before:bg-slate-200">
              {(task.activityHistory || []).map((act: any, idx: number) => (
                <div key={idx} className="relative text-xs">
                  <div className="absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white bg-secondary" />
                  <div className="flex justify-between">
                    <span className="font-bold capitalize text-slate-900">{act.action?.replace('_', ' ')}</span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(act.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </div>
                  <p className="text-slate-600 mt-0.5">{act.details}</p>
                  {act.performedBy && (
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      By {act.performedBy.firstName} {act.performedBy.lastName}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {activeTab === 'comments' && (
        <Card className="p-5 border-slate-200 bg-white space-y-4">
          <div className="space-y-3 max-h-80 overflow-y-auto">
            {task.comments && task.comments.length > 0 ? (
              task.comments.map((c: any, idx: number) => (
                <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-bold text-slate-900">
                      {c.userId?.firstName} {c.userId?.lastName || 'Team Member'}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(c.createdAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </div>
                  <p className="text-slate-700">{c.text}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-slate-400 italic text-center py-6">No discussions on this task yet.</p>
            )}
          </div>

          <form onSubmit={handleAddComment} className="pt-3 border-t border-slate-200 flex gap-2">
            <input
              type="text"
              placeholder="Write an update for stakeholders..."
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-secondary"
            />
            <Button type="submit" variant="default" disabled={isSubmittingComment || !newComment.trim()} className="gap-1.5 text-xs">
              <Send className="h-3.5 w-3.5" />
              Post
            </Button>
          </form>
        </Card>
      )}

      <SmartAssignModal
        task={isSmartAssignOpen ? task : null}
        open={isSmartAssignOpen}
        onOpenChange={setIsSmartAssignOpen}
        onAssignmentSuccess={() => {
          setIsSmartAssignOpen(false);
          loadData();
        }}
      />

      {/* Upload & Submit Stage Work Modal */}
      {submitModalStage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
          onClick={() => !isSubmittingWork && setSubmitModalStage(null)}
        >
          <form
            onSubmit={handleConfirmStageWorkSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Upload &amp; Submit Stage Work
                </h3>
                <p className="text-[11px] text-slate-500">
                  Stage {submitModalStage.order}: {submitModalStage.title} &bull;{' '}
                  {user?.role === 'lead'
                    ? 'Sent to Manager for approval'
                    : 'Sent to Team Lead / Manager for acceptance'}
                </p>
              </div>
              <button
                type="button"
                disabled={isSubmittingWork}
                onClick={() => setSubmitModalStage(null)}
                className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              {submitWorkError && (
                <div className="p-2.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-medium">
                  {submitWorkError}
                </div>
              )}

              <div>
                <label className="font-semibold text-slate-800 block mb-1.5">
                  Attach Completed File (Excel, PDF, or Screenshot — Optional, Max 10 MB)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 text-[#2563EB] font-semibold hover:bg-blue-100 cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{submitFile ? 'Replace File' : 'Upload PDF / Excel / Photo'}</span>
                    <input
                      type="file"
                      accept=".pdf,.xlsx,.xls,.csv,image/*"
                      className="hidden"
                      onChange={handleSubmitFilePick}
                    />
                  </label>
                  {submitFile && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-slate-800 font-medium">
                      <Paperclip className="h-3 w-3 text-blue-600" />
                      <span className="max-w-[200px] truncate">{submitFile.name}</span>
                      <button
                        type="button"
                        onClick={() => setSubmitFile(null)}
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  )}
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-800 block mb-1.5">
                  Work Completion Summary / Update Note
                </label>
                <textarea
                  rows={3}
                  value={submitNote}
                  onChange={(e) => setSubmitNote(e.target.value)}
                  placeholder="Describe completed work, updated Excel sheet changes, or verification details..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-800 block mb-1">
                  Hours Spent (Optional)
                </label>
                <input
                  type="number"
                  min="0.25"
                  max="24"
                  step="0.25"
                  value={submitHours}
                  onChange={(e) => setSubmitHours(e.target.value)}
                  placeholder="e.g. 2.5 (automatically submits a pending timesheet entry)"
                  className="w-full h-9 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  If entered, WorkSphere logs these hours to Timesheets for Manager/Lead approval.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={submitSendToChat}
                    onChange={(e) => setSubmitSendToChat(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>Notify &amp; send uploaded work in Team Chat to:</span>
                </label>
                <select
                  value={submitRecipientId}
                  onChange={(e) => setSubmitRecipientId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-800"
                >
                  <option value="">Assigned Team Lead / Reporting Manager (Auto)</option>
                  {users
                    .filter((u) => ['lead', 'manager', 'admin'].includes(u.role) && u._id !== user?._id)
                    .map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.firstName} {u.lastName} ({u.role})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmittingWork}
                onClick={() => setSubmitModalStage(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSubmittingWork}
                className="gap-1.5 bg-[#16A34A] hover:bg-[#15803D] text-white"
              >
                {isSubmittingWork ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                )}
                {isSubmittingWork ? 'Submitting...' : 'Upload & Submit Work'}
              </Button>
            </div>
          </form>
        </div>
      )}

      {stagePreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-xs p-4"
          onClick={() => setStagePreview(null)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <span className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                {stagePreview.name}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={stagePreview.viewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3 w-3" />
                  Open in Tab
                </a>
                <a
                  href={stagePreview.downloadUrl}
                  download={stagePreview.name}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-200 bg-blue-50 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100"
                >
                  <Download className="h-3 w-3" />
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setStagePreview(null)}
                  className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center">
              {stagePreview.type === 'image' ? (
                <img
                  src={stagePreview.viewUrl}
                  alt={stagePreview.name}
                  className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-sm bg-white"
                />
              ) : (
                <iframe
                  src={stagePreview.viewUrl}
                  title={stagePreview.name}
                  className="w-full h-[74vh] rounded-lg border border-slate-200 bg-white"
                />
              )}
            </div>
          </div>
        </div>
      )}
      <EditTaskModal
        task={task}
        open={isEditTaskOpen}
        onOpenChange={setIsEditTaskOpen}
        onTaskUpdated={(updatedTask) => {
          setTask((prev: any) => ({ ...prev, ...updatedTask }));
        }}
      />

      <DeleteTaskDialog
        task={task}
        open={isDeleteTaskOpen}
        onOpenChange={setIsDeleteTaskOpen}
        onTaskDeleted={() => {
          router.push('/dashboard/tasks');
        }}
      />
    </div>
  );
}
