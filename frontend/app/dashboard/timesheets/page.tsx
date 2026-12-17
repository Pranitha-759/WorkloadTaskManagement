'use client';

import React, { useState, useEffect } from 'react';
import { Clock, Plus, CheckCircle2, XCircle, AlertCircle, Check, X, FileText } from 'lucide-react';
import { api } from '../../../services/api';
import { TimesheetEntry, Task } from '../../../types';
import { useAuthStore } from '../../../store/useAuthStore';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../../components/ui/dialog';

export default function TimesheetsPage() {
  const { user } = useAuthStore();
  const [entries, setEntries] = useState<TimesheetEntry[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [showLogModal, setShowLogModal] = useState(false);

  // Review & Rejection State
  const [rejectModalEntry, setRejectModalEntry] = useState<TimesheetEntry | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewSuccessMsg, setReviewSuccessMsg] = useState<string | null>(null);
  const [reviewComment, setReviewComment] = useState('');

  // Form State
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [hours, setHours] = useState(8);
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isManagerOrAdmin =
    user?.role === 'admin' ||
    user?.role === 'manager' ||
    user?.role === 'lead' ||
    user?.role === 'visitor';

  const fetchData = async () => {
    try {
      setIsLoading(true);
      const [timesheetRes, taskRes]: any = await Promise.all([
        api.get('/timesheets'),
        api.get('/tasks'),
      ]);

      if (timesheetRes.success) setEntries(timesheetRes.data || []);
      if (taskRes.success) setTasks(taskRes.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setMounted(true);
    fetchData();
  }, []);

  const handleLogTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskId || !description) return;
    setIsSubmitting(true);
    try {
      const res: any = await api.post('/timesheets', {
        taskId: selectedTaskId,
        date,
        hoursLogged: Number(hours),
        description,
      });

      if (res.success) {
        setShowLogModal(false);
        setDescription('');
        fetchData();
      }
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to log timesheet');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReview = async (id: string, action: 'approved' | 'rejected', comment?: string) => {
    try {
      setReviewingId(id);
      const endpoint = action === 'approved' ? 'approve' : 'reject';
      await api.patch(`/timesheets/${id}/${endpoint}`, {
        action,
        comment: comment || undefined,
      });
      setReviewComment('');
      setRejectModalEntry(null);
      setReviewSuccessMsg(`Timesheet successfully ${action}!`);
      setTimeout(() => setReviewSuccessMsg(null), 4000);
      await fetchData();
    } catch (err: any) {
      console.error(err);
      alert(err.message || `Failed to ${action} timesheet.`);
    } finally {
      setReviewingId(null);
    }
  };

  const myAssignableTasks = tasks.filter((t) => {
    if (user?.role === 'visitor' || user?.role === 'admin' || user?.role === 'manager') return true;
    if (!t.assignee) return false;
    return (t.assignee as any)?._id === user?._id || t.assignee._id === user?._id;
  });

  if (!mounted || isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">Timesheets</h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Daily working hour tracking, task effort allocation, and review workflows
          </p>
        </div>
        <Button size="sm" variant="default" onClick={() => setShowLogModal(true)} className="gap-1.5">
          <Plus className="h-3.5 w-3.5" />
          <span>Log Hours</span>
        </Button>
      </div>

      {/* Review Success Banner */}
      {reviewSuccessMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 text-[#16A34A] rounded-md text-xs font-medium">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{reviewSuccessMsg}</span>
        </div>
      )}

      {/* Timesheet Entries Table */}
      <Card className="overflow-hidden">
        <CardHeader className="border-b border-[#E2E8F0] px-5 py-3.5 flex flex-row items-center justify-between">
          <CardTitle className="text-[15px] font-semibold text-[#172033]">Logged Time Entries</CardTitle>
          <span className="text-xs text-[#64748B] font-medium tabular-nums">Total: {entries.length}</span>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="bg-[#F5F7FA] border-b border-[#E2E8F0] text-[#64748B] text-xs font-medium">
                <th className="px-5 py-2.5">Employee</th>
                <th className="px-4 py-2.5">Task</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Hours</th>
                <th className="px-4 py-2.5">Description</th>
                <th className="px-4 py-2.5">Status</th>
                {isManagerOrAdmin && <th className="px-5 py-2.5 text-right">Review Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-slate-400">
                    No timesheet entries recorded yet.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr key={entry._id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {entry.employeeId?.firstName} {entry.employeeId?.lastName}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block">{entry.taskId?.key}</span>
                      <span className="text-slate-500 truncate max-w-[180px] block text-[11px]">{entry.taskId?.title}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 tabular-nums">
                      {new Date(entry.date).toISOString().split('T')[0]}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 tabular-nums">{entry.hoursLogged} hrs</td>
                    <td className="px-4 py-3.5 text-slate-600 max-w-xs truncate">{entry.description}</td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant={
                          entry.status === 'approved'
                            ? 'success'
                            : entry.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                        }
                        className="capitalize text-[10px]"
                      >
                        {entry.status}
                      </Badge>
                    </td>
                    {isManagerOrAdmin && (
                      <td className="px-4 py-3.5 text-right">
                        {entry.status === 'submitted' ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleReview(entry._id, 'approved')}
                              disabled={reviewingId === entry._id}
                              className="p-1.5 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 transition-colors cursor-pointer"
                              title="Approve timesheet"
                            >
                              {reviewingId === entry._id ? (
                                <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
                              ) : (
                                <Check className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              onClick={() => {
                                setRejectModalEntry(entry);
                                setReviewComment('');
                              }}
                              disabled={reviewingId === entry._id}
                              className="p-1.5 rounded-md bg-red-50 text-danger hover:bg-red-100 disabled:opacity-50 transition-colors cursor-pointer"
                              title="Reject timesheet"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Reviewed</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Log Time Modal */}
      <Dialog open={showLogModal} onOpenChange={setShowLogModal}>
        <DialogHeader>
          <DialogTitle>Log Daily Working Hours</DialogTitle>
          <DialogDescription>
            Record actual hours dedicated to your assigned task. Once approved by your manager, this updates actual effort metrics.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleLogTime} className="space-y-4 py-4 text-xs">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">Select Assigned Task *</label>
            <select
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-secondary"
              required
            >
              <option value="">-- Choose Task --</option>
              {tasks.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.key} - {t.title}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Date *</label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Hours Logged *</label>
              <Input
                type="number"
                min="0.25"
                max="24"
                step="0.25"
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                required
              />
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-700 block mb-1">Work Done Description *</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detailed description of accomplishments and code changes..."
              className="w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-secondary"
              required
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setShowLogModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="default" isLoading={isSubmitting}>
              Submit Timesheet for Review
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* Reject Confirmation Modal */}
      <Dialog open={!!rejectModalEntry} onOpenChange={(open) => !open && setRejectModalEntry(null)}>
        <DialogHeader>
          <DialogTitle className="text-danger flex items-center gap-2">
            <XCircle className="h-5 w-5 text-danger" />
            <span>Reject Timesheet Entry</span>
          </DialogTitle>
          <DialogDescription>
            Provide an optional reason for returning this timesheet to{' '}
            <strong className="text-slate-800">
              {rejectModalEntry?.employeeId?.firstName} {rejectModalEntry?.employeeId?.lastName}
            </strong>{' '}
            ({rejectModalEntry?.hoursLogged} hrs on {rejectModalEntry?.taskId?.key}).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-3 text-xs">
          <div>
            <label className="font-semibold text-slate-700 block mb-1">
              Rejection Reason / Feedback (Optional)
            </label>
            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="e.g. Please split logged hours between backend API and unit testing tasks..."
              className="w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-400"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => setRejectModalEntry(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            isLoading={reviewingId === rejectModalEntry?._id}
            onClick={() => rejectModalEntry && handleReview(rejectModalEntry._id, 'rejected', reviewComment)}
          >
            Confirm Rejection
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}

