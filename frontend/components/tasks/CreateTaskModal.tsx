'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Sparkles, Calendar, Clock, AlertCircle, X, ListChecks } from 'lucide-react';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../ui/dialog';
import { SkillTagPicker } from '../skills/SkillTagPicker';
import { TaskAttachmentsPanel, TaskAttachmentItem } from './TaskAttachmentsPanel';

interface CreateTaskModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onTaskCreated: (newTask: any) => void;
}

export const CreateTaskModal: React.FC<CreateTaskModalProps> = ({
  open,
  onOpenChange,
  onTaskCreated,
}) => {
  const { user } = useAuthStore();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [projectId, setProjectId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [priority, setPriority] = useState('medium');
  const [estimatedHours, setEstimatedHours] = useState(8);
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );

  const [projects, setProjects] = useState<any[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [attachments, setAttachments] = useState<TaskAttachmentItem[]>([]);
  const [stages, setStages] = useState<
    { title: string; stakeholderRole: string; assignee: string }[]
  >([
    { title: 'Requirements & Scope', stakeholderRole: 'Product / Lead', assignee: '' },
    { title: 'Core Implementation', stakeholderRole: 'Developer', assignee: '' },
    { title: 'Testing & QA Verification', stakeholderRole: 'QA Engineer', assignee: '' },
    { title: 'Final Review & Sign-off', stakeholderRole: 'Stakeholder', assignee: '' },
  ]);
  const [newStageTitle, setNewStageTitle] = useState('');
  const [newStageRole, setNewStageRole] = useState('Contributor');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      if (user?.role === 'manager' && user?._id) {
        setStages((prev) =>
          prev.map((st, idx) =>
            (idx === prev.length - 1 || /review|sign-off|approval/i.test(st.title)) && !st.assignee
              ? { ...st, assignee: user._id }
              : st
          )
        );
      } else if (user?.role === 'lead' && user?._id) {
        setStages((prev) =>
          prev.map((st, idx) =>
            (idx === 0 || /requirement|scope|architecture|design/i.test(st.title)) && !st.assignee
              ? { ...st, assignee: user._id }
              : st
          )
        );
        const leadDeptId = typeof user.departmentId === 'object' ? user.departmentId?._id : user.departmentId;
        if (leadDeptId && !departmentId) {
          setDepartmentId(leadDeptId);
        }
      }
      const usersEndpoint = ['manager', 'lead'].includes(user?.role || '') ? '/users?scope=team' : '/users';
      Promise.all([
        api.get('/projects').then((res: any) => setProjects(res.data || [])),
        api.get('/departments').then((res: any) => setDepartments(res.data || [])),
        api.get('/skills').then((res: any) => setSkills(res.data || [])),
        api.get(usersEndpoint).then((res: any) => setUsers(res.data || [])).catch(() => null),
      ]).catch((err) => console.error(err));
    }
  }, [open, user?._id, user?.role]);

  // Set default project & department if available
  useEffect(() => {
    if (projects.length > 0 && !projectId) {
      setProjectId(projects[0]._id);
      setDepartmentId(projects[0].departmentId?._id || projects[0].departmentId || '');
    }
  }, [projects]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !projectId || !departmentId) {
      setError('Please fill out all required fields.');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const cleanedStages = stages
        .filter((s) => s.title.trim())
        .map((st, idx) => ({
          title: st.title.trim(),
          order: idx + 1,
          status: 'pending' as const,
          stakeholderRole: st.stakeholderRole.trim() || 'Contributor',
          ...(st.assignee ? { assignee: st.assignee } : {}),
        }));

      const payload = {
        title,
        description,
        project: projectId,
        department: departmentId,
        priority,
        estimatedHours: Number(estimatedHours),
        startDate: new Date(startDate).toISOString(),
        dueDate: new Date(dueDate).toISOString(),
        requiredSkills: selectedSkills.map((sId) => ({ skillId: sId, minProficiency: 3 })),
        attachments: attachments.length > 0 ? attachments : undefined,
        stages: cleanedStages.length > 0 ? cleanedStages : undefined,
      };

      const res: any = await api.post('/tasks', payload);
      if (res.success) {
        onTaskCreated(res.data);
        onOpenChange(false);
        // Reset form
        setTitle('');
        setDescription('');
        setAttachments([]);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to create task');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleSkill = (skillId: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skillId) ? prev.filter((s) => s !== skillId) : [...prev, skillId]
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <DialogTitle>Create New WorkSphere Task</DialogTitle>
        <DialogDescription>
          Specify workload requirements and required skills for smart capacity-aware dispatch.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4 py-4 text-xs">
        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Task Title *</label>
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Implement Socket.IO Notification Delivery System"
            required
          />
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Technical details, acceptance criteria, dependencies..."
            className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-secondary/40 focus:border-secondary h-20"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Project *</label>
            <select
              value={projectId}
              onChange={(e) => {
                setProjectId(e.target.value);
                const p = projects.find((proj) => proj._id === e.target.value);
                if (p && p.departmentId) {
                  setDepartmentId(p.departmentId._id || p.departmentId);
                }
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-secondary"
              required
            >
              {projects.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.title} ({p.key})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Department *</label>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-secondary"
              required
            >
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="w-full h-10 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-secondary capitalize"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Est. Hours</label>
            <Input
              type="number"
              min="0.5"
              step="0.5"
              value={estimatedHours}
              onChange={(e) => setEstimatedHours(Number(e.target.value))}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Start Date</label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="cursor-pointer"
              required
            />
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Due Date</label>
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="cursor-pointer"
              required
            />
          </div>
        </div>

        {/* Required Skills Tag Selector */}
        <SkillTagPicker
          skills={skills}
          selectedIds={selectedSkills}
          onToggle={toggleSkill}
          onSkillCreated={(newSkill) =>
            setSkills((prev) => (prev.some((x) => x._id === newSkill._id) ? prev : [...prev, newSkill]))
          }
          label="Required Skills (Used by Smart Task Assignment Engine)"
          allowCustomCreate={true}
        />

        {/* Task Clearance Documents (PDF, Excel, Photos) */}
        <TaskAttachmentsPanel
          attachments={attachments}
          canManage={true}
          compact={true}
          onDraftAdd={(item) => setAttachments((prev) => [...prev, item])}
          onDraftRemove={(idx) => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
        />

        {/* Execution Stages & Per-Stage Stakeholders */}
        <div>
          <label className="font-semibold text-slate-700 flex items-center gap-1.5 mb-1.5">
            <ListChecks className="h-3.5 w-3.5 text-secondary" />
            Task Stages & Stakeholders ({stages.length} steps)
          </label>
          <div className="space-y-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg max-h-56 overflow-y-auto">
            {stages.map((st, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                <span className="col-span-1 text-[10px] font-bold text-slate-400 text-center">{idx + 1}.</span>
                <Input
                  value={st.title}
                  onChange={(e) => {
                    const updated = [...stages];
                    updated[idx] = { ...updated[idx], title: e.target.value };
                    setStages(updated);
                  }}
                  className="col-span-4 h-7 text-xs bg-white"
                  placeholder={`Stage ${idx + 1}`}
                />
                <Input
                  value={st.stakeholderRole}
                  onChange={(e) => {
                    const updated = [...stages];
                    updated[idx] = { ...updated[idx], stakeholderRole: e.target.value };
                    setStages(updated);
                  }}
                  className="col-span-3 h-7 text-[11px] bg-white"
                  placeholder="Role (e.g. QA)"
                />
                <select
                  value={st.assignee}
                  onChange={(e) => {
                    const updated = [...stages];
                    updated[idx] = { ...updated[idx], assignee: e.target.value };
                    setStages(updated);
                  }}
                  className="col-span-3 h-7 rounded-md border border-slate-200 bg-white px-2 text-[11px] text-slate-800"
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
                <div className="col-span-1 flex justify-end">
                  {stages.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setStages(stages.filter((_, i) => i !== idx))}
                      className="p-1 text-slate-400 hover:text-red-600 rounded"
                      title="Remove stage"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            <div className="grid grid-cols-12 gap-1.5 pt-1 border-t border-slate-200/80">
              <div className="col-span-1" />
              <Input
                value={newStageTitle}
                onChange={(e) => setNewStageTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newStageTitle.trim()) {
                    e.preventDefault();
                    setStages([
                      ...stages,
                      { title: newStageTitle.trim(), stakeholderRole: newStageRole.trim() || 'Contributor', assignee: '' },
                    ]);
                    setNewStageTitle('');
                  }
                }}
                placeholder="Add stage (e.g. UAT Sign-off)..."
                className="col-span-5 h-7 text-xs bg-white"
              />
              <Input
                value={newStageRole}
                onChange={(e) => setNewStageRole(e.target.value)}
                placeholder="Role"
                className="col-span-3 h-7 text-[11px] bg-white"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="col-span-3 h-7 text-[11px]"
                onClick={() => {
                  if (newStageTitle.trim()) {
                    setStages([
                      ...stages,
                      { title: newStageTitle.trim(), stakeholderRole: newStageRole.trim() || 'Contributor', assignee: '' },
                    ]);
                    setNewStageTitle('');
                  }
                }}
              >
                <Plus className="h-3 w-3 mr-1" />
                Add Stage
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="default" isLoading={isLoading}>
            Create Task & Open Smart Assign
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
};

