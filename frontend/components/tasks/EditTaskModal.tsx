'use client';

import React, { useState, useEffect } from 'react';
import { Pencil, Trash2, AlertTriangle, Calendar, Clock, AlertCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogContent, DialogFooter } from '../ui/dialog';

interface EditTaskModalProps {
  task: any | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTaskUpdated: (updatedTask: any) => void;
}

function toInputDate(value: any, fallbackOffsetDays = 0): string {
  if (value) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().split('T')[0];
    }
  }
  return new Date(Date.now() + fallbackOffsetDays * 86400000).toISOString().split('T')[0];
}

export const EditTaskModal: React.FC<EditTaskModalProps> = ({
  task,
  open,
  onOpenChange,
  onTaskUpdated,
}) => {
  const { user } = useAuthStore();
  const canFinalizeApproval = ['admin', 'manager', 'visitor'].includes(user?.role || '');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [priority, setPriority] = useState('medium');
  const [status, setStatus] = useState('todo');
  const [estimatedHours, setEstimatedHours] = useState(8);
  const [remainingHours, setRemainingHours] = useState(8);
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');

  const [projects, setProjects] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !task) return;

    setTitle(task.title || '');
    setDescription(task.description || '');
    setProjectId(typeof task.project === 'object' ? task.project?._id || '' : task.project || '');
    setDepartmentId(typeof task.department === 'object' ? task.department?._id || '' : task.department || '');
    setAssigneeId(typeof task.assignee === 'object' ? task.assignee?._id || '' : task.assignee || '');
    setPriority(task.priority || 'medium');
    setStatus(task.status || 'todo');
    setEstimatedHours(Number(task.estimatedHours) || 8);
    setRemainingHours(task.remainingHours !== undefined ? Number(task.remainingHours) : Number(task.estimatedHours) || 0);
    setStartDate(toInputDate(task.startDate, 0));
    setDueDate(toInputDate(task.dueDate, 5));
    setError(null);

    const usersEndpoint = ['manager', 'lead'].includes(user?.role || '') ? '/users?scope=team' : '/users';
    Promise.all([
      api.get('/projects').then((res: any) => setProjects(res.data || [])),
      api.get('/departments').then((res: any) => setDepartments(res.data || [])),
      api.get(usersEndpoint).then((res: any) => setUsers(res.data || [])),
    ]).catch((err) => console.error('Failed to load edit task lookups', err));
  }, [open, task]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!task?._id) return;
    if (!title.trim() || title.trim().length < 3) {
      setError('Task title must be at least 3 characters.');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const payload: Record<string, any> = {
        title: title.trim(),
        description: description.trim(),
        priority,
        status,
        estimatedHours: Math.max(0.5, Number(estimatedHours) || 8),
        remainingHours: Math.max(0, Number(remainingHours) || 0),
        assignee: assigneeId || null,
        startDate,
        dueDate,
      };
      if (projectId) payload.project = projectId;
      if (departmentId) payload.department = departmentId;

      const res: any = await api.patch(`/tasks/${task._id}`, payload);
      if (res.success && res.data) {
        onTaskUpdated(res.data);
        onOpenChange(false);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('worksphere:refresh'));
        }
      } else {
        setError(res.message || 'Unable to update task');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err.message || 'Failed to update task');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} maxWidthClassName="max-w-2xl">
      <DialogHeader>
        <div className="flex items-center gap-2">
          <Pencil className="h-4 w-4 text-[#2563EB]" />
          <DialogTitle>Edit Task {task?.key ? `(${task.key})` : ''}</DialogTitle>
        </div>
        <DialogDescription>
          Update task details, assignee, schedule, priority, or workflow status.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4 mt-4 text-xs">
        {error && (
          <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-md flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Task Title *</label>
          <Input
            required
            placeholder="Task title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Description</label>
          <textarea
            rows={3}
            placeholder="Technical specifications and deliverable context..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full rounded-md border border-slate-200 p-2.5 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Project</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
            >
              <option value="">Select Project</option>
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  [{p.key}] {p.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Department</label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
            >
              <option value="">Select Department</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Assigned Employee</label>
            <select
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
            >
              <option value="">Unassigned</option>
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

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
            >
              <option value="backlog">Backlog</option>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="under_review">Under Review</option>
              <option value="blocked">Blocked</option>
              <option value="completed" disabled={!canFinalizeApproval}>
                {canFinalizeApproval ? 'Completed' : 'Completed (Admin/Manager only)'}
              </option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-slate-400" />
              Est. Hours
            </label>
            <Input
              type="number"
              min="0.5"
              step="0.5"
              value={estimatedHours}
              onChange={(e) => setEstimatedHours(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Remaining Hrs</label>
            <Input
              type="number"
              min="0"
              step="0.5"
              value={remainingHours}
              onChange={(e) => setRemainingHours(Number(e.target.value))}
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1 flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              Start Date
            </label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Due Date</label>
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter className="pt-4">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isLoading}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="default"
            isLoading={isLoading}
            className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
          >
            Save Changes
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
};

interface DeleteTaskDialogProps {
  task: any | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTaskDeleted: (deletedTaskId: string) => void;
}

export const DeleteTaskDialog: React.FC<DeleteTaskDialogProps> = ({
  task,
  open,
  onOpenChange,
  onTaskDeleted,
}) => {
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) setError(null);
  }, [open, task]);

  const handleDelete = async () => {
    if (!task?._id) return;
    setIsDeleting(true);
    setError(null);
    try {
      const res: any = await api.delete(`/tasks/${task._id}`);
      if (res.success) {
        onTaskDeleted(task._id);
        onOpenChange(false);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('worksphere:refresh'));
        }
      } else {
        setError(res.message || 'Unable to delete task');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err.message || 'Failed to delete task');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} maxWidthClassName="max-w-md">
      <DialogHeader>
        <div className="flex items-center gap-2 text-red-600">
          <AlertTriangle className="h-4 w-4" />
          <DialogTitle className="text-red-700">Delete Task {task?.key ? `(${task.key})` : ''}</DialogTitle>
        </div>
        <DialogDescription>
          Are you sure you want to permanently remove this task? This action cannot be undone.
        </DialogDescription>
      </DialogHeader>

      <DialogContent className="space-y-3 pt-3 text-xs">
        {task && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <span className="font-mono font-bold text-[#2563EB]">{task.key}</span>
            <p className="font-semibold text-slate-900 mt-0.5">{task.title}</p>
            {task.assignee && (
              <p className="text-[11px] text-slate-500 mt-1">
                Assignee: {task.assignee.firstName} {task.assignee.lastName}
              </p>
            )}
          </div>
        )}

        {error && (
          <div className="p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-md flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </DialogContent>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isDeleting}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="danger"
          onClick={handleDelete}
          isLoading={isDeleting}
          className="gap-1.5"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete Task
        </Button>
      </DialogFooter>
    </Dialog>
  );
};
