'use client';

import React, { useState, useEffect } from 'react';
import { Calendar, Plus, CheckCircle2, XCircle, AlertCircle, Check, X } from 'lucide-react';
import { api } from '../../../services/api';
import { LeaveRequest } from '../../../types';
import { useAuthStore } from '../../../store/useAuthStore';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Card, CardHeader, CardTitle, CardContent } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../../../components/ui/dialog';

export default function LeavesPage() {
  const { user } = useAuthStore();
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [holidays, setHolidays] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const [showApplyModal, setShowApplyModal] = useState(false);

  // Review & Rejection State
  const [rejectModalLeave, setRejectModalLeave] = useState<LeaveRequest | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewSuccessMsg, setReviewSuccessMsg] = useState<string | null>(null);
  const [reviewErrorMsg, setReviewErrorMsg] = useState<string | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'pending' | 'wfh' | 'leave'>('all');

  // Form
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [leaveType, setLeaveType] = useState('annual');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Holiday modal state
  const [showHolidayModal, setShowHolidayModal] = useState(false);
  const [holidayName, setHolidayName] = useState('');
  const [holidayDate, setHolidayDate] = useState(new Date().toISOString().split('T')[0]);
  const [holidayRecurring, setHolidayRecurring] = useState(false);
  const [holidayDesc, setHolidayDesc] = useState('');
  const [isSubmittingHoliday, setIsSubmittingHoliday] = useState(false);

  const isManagerOrAdmin =
    user?.role === 'admin' || user?.role === 'manager' || user?.role === 'visitor';

  const canReviewLeave = (leave: LeaveRequest) => {
    const emp = leave.employeeId;
    const empId = emp?._id || emp;
    // Corporate rule: prevent self-approval of one's own leave request
    if (user?.role !== 'visitor' && empId && user?._id === empId) {
      return false;
    }
    if (user?.role === 'visitor' || user?.role === 'manager') return true;
    if (user?.role === 'admin') {
      // Reporting Managers review employee & team lead leaves; Admin approves Managers' leaves
      return !['employee', 'lead'].includes(emp?.role || '');
    }
    return false;
  };

  const fetchData = async () => {
    try {
      setIsLoading(true);
      const [leaveRes, holRes]: any = await Promise.all([
        api.get('/leaves', { noCache: true }),
        api.get('/holidays'),
      ]);

      if (leaveRes.success) setLeaves(leaveRes.data || []);
      if (holRes.success) setHolidays(holRes.data || []);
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

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const res: any = await api.post('/leaves', {
        startDate,
        endDate,
        leaveType,
        reason,
      });

      if (res.success) {
        setShowApplyModal(false);
        setReason('');
        setReviewSuccessMsg(
          leaveType === 'wfh'
            ? 'Work From Home (WFH) request submitted for approval.'
            : 'Leave request submitted successfully.'
        );
        setTimeout(() => setReviewSuccessMsg(null), 4000);
        await fetchData();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to submit leave request');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReview = async (id: string, action: 'approved' | 'rejected', comment?: string) => {
    try {
      setReviewingId(id);
      setReviewErrorMsg(null);
      const endpoint = action === 'approved' ? 'approve' : 'reject';
      await api.patch(`/leaves/${id}/${endpoint}`, {
        action,
        comment: comment || 'Reviewed by management',
      });
      setReviewComment('');
      setRejectModalLeave(null);
      setReviewSuccessMsg(`Leave request successfully ${action}.`);
      setTimeout(() => setReviewSuccessMsg(null), 4000);
      await fetchData();
    } catch (err: any) {
      console.error(err);
      setReviewErrorMsg(err.message || `Failed to ${action} leave request.`);
      setTimeout(() => setReviewErrorMsg(null), 5000);
    } finally {
      setReviewingId(null);
    }
  };

  const handleCancelLeave = async (id: string) => {
    try {
      setReviewingId(id);
      setReviewErrorMsg(null);
      await api.patch(`/leaves/${id}/cancel`, {});
      setReviewSuccessMsg('Leave request cancelled.');
      setTimeout(() => setReviewSuccessMsg(null), 4000);
      await fetchData();
    } catch (err: any) {
      setReviewErrorMsg(err.message || 'Failed to cancel leave request.');
      setTimeout(() => setReviewErrorMsg(null), 5000);
    } finally {
      setReviewingId(null);
    }
  };

  const handleAddHoliday = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayName || !holidayDate) return;
    setIsSubmittingHoliday(true);
    try {
      const res: any = await api.post('/holidays', {
        name: holidayName,
        date: holidayDate,
        isRecurringYearly: holidayRecurring,
        description: holidayDesc || undefined,
      });
      if (res.success) {
        setShowHolidayModal(false);
        setHolidayName('');
        setHolidayDesc('');
        setHolidayRecurring(false);
        setReviewSuccessMsg('Organization holiday added to capacity calendar.');
        setTimeout(() => setReviewSuccessMsg(null), 4000);
        await fetchData();
      }
    } catch (err: any) {
      setReviewErrorMsg(err.message || 'Failed to add holiday');
      setTimeout(() => setReviewErrorMsg(null), 5000);
    } finally {
      setIsSubmittingHoliday(false);
    }
  };

  if (!mounted || isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-800 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">
            Leaves, Work From Home &amp; Holidays
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Reporting Managers approve team leave &amp; WFH requests (Managers report to Admin; WFH preserves 100% capacity)
          </p>
        </div>
        <Button
          size="sm"
          variant="default"
          onClick={() => setShowApplyModal(true)}
          className="gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Apply Leave / WFH</span>
        </Button>
      </div>

      {/* Feedback Banners */}
      {reviewSuccessMsg && (
        <div className="flex items-center gap-2 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-md text-xs font-medium ws-fade-rise">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{reviewSuccessMsg}</span>
        </div>
      )}

      {reviewErrorMsg && (
        <div className="flex items-center gap-2 p-2.5 bg-red-50 border border-red-200 text-red-700 rounded-md text-xs font-medium ws-fade-rise">
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          <span>{reviewErrorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Leave & WFH Requests Table */}
        <Card className="lg:col-span-2 border-slate-200 overflow-hidden">
          <CardHeader className="border-b border-slate-100 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <CardTitle className="text-sm font-semibold text-slate-900">
                {user?.role === 'employee'
                  ? 'My Leave & WFH Applications'
                  : user?.role === 'manager' || user?.role === 'lead'
                  ? 'Team Leave & WFH Applications'
                  : 'Leave & WFH Applications'}
              </CardTitle>
              <span className="text-xs text-slate-500 font-medium tabular-nums">({leaves.length})</span>
            </div>
            <div className="flex flex-wrap items-center gap-1 text-[11px]">
              {[
                { key: 'all', label: 'All' },
                { key: 'pending', label: user?.role === 'employee' ? 'Pending' : 'Pending Approvals' },
                { key: 'wfh', label: 'Work From Home' },
                { key: 'leave', label: 'Leaves' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setTypeFilter(f.key as any)}
                  className={`px-2.5 py-1 rounded border transition-colors cursor-pointer font-medium ${
                    typeFilter === f.key
                      ? 'bg-[#17243A] text-white border-[#17243A]'
                      : 'bg-white text-[#64748B] border-[#E2E8F0] hover:text-[#172033]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs min-w-[600px]">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
                  <th className="px-4 py-2.5">Employee</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Period</th>
                  <th className="px-4 py-2.5">Days / Hours</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(() => {
                  const visibleLeaves = leaves.filter((l) => {
                    if (typeFilter === 'pending') return l.status === 'pending';
                    if (typeFilter === 'wfh') return l.leaveType === 'wfh';
                    if (typeFilter === 'leave') return l.leaveType !== 'wfh';
                    return true;
                  });
                  if (visibleLeaves.length === 0) {
                    return (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-400">
                          No matching leave or Work From Home requests found.
                        </td>
                      </tr>
                    );
                  }
                  return visibleLeaves.map((leave, idx) => (
                    <tr
                      key={leave._id}
                      style={{ animationDelay: `${Math.min(idx * 30, 180)}ms` }}
                      className="hover:bg-slate-50/60 transition-colors ws-fade-rise"
                    >
                      <td className="px-4 py-3 font-medium text-slate-900">
                        <div>
                          <span>
                            {leave.employeeId?.firstName} {leave.employeeId?.lastName}
                          </span>
                          {leave.reason && (
                            <p className="text-[11px] font-normal text-slate-500 truncate max-w-[200px]" title={leave.reason}>
                              {leave.reason}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {leave.leaveType === 'wfh' ? (
                          <Badge variant="accent" className="text-[10px]">
                            Work From Home (WFH)
                          </Badge>
                        ) : (
                          <span className="capitalize text-slate-700">{leave.leaveType}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600 tabular-nums">
                        {new Date(leave.startDate).toISOString().split('T')[0]} to{' '}
                        {new Date(leave.endDate).toISOString().split('T')[0]}
                      </td>
                      <td className="px-4 py-3 text-slate-700 font-medium tabular-nums">
                        {leave.totalDays} days ({leave.totalHours}h{leave.leaveType === 'wfh' ? ' remote' : ''})
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            leave.status === 'approved'
                              ? 'success'
                              : leave.status === 'rejected'
                              ? 'danger'
                              : 'warning'
                          }
                          className="capitalize text-[10px]"
                        >
                          {leave.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {leave.status === 'pending' ? (
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {canReviewLeave(leave) ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleReview(leave._id, 'approved')}
                                  disabled={reviewingId === leave._id}
                                  className="p-1.5 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 transition-colors cursor-pointer"
                                  title="Approve leave"
                                >
                                  {reviewingId === leave._id ? (
                                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-600 border-t-transparent" />
                                  ) : (
                                    <Check className="h-4 w-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectModalLeave(leave);
                                    setReviewComment('');
                                  }}
                                  disabled={reviewingId === leave._id}
                                  className="p-1.5 rounded-md bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-50 transition-colors cursor-pointer"
                                  title="Reject leave"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </>
                            ) : user?.role === 'admin' &&
                              ['employee', 'lead'].includes(leave.employeeId?.role) ? (
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-[#2563EB] border border-blue-200 whitespace-nowrap"
                                title="Corporate policy: Employee & Team Lead leaves are reviewed by their Reporting Manager"
                              >
                                Mgr:{' '}
                                {leave.employeeId?.managerId?.firstName
                                  ? `${leave.employeeId.managerId.firstName} ${leave.employeeId.managerId.lastName || ''}`.trim()
                                  : 'Reporting Manager'}
                              </span>
                            ) : null}
                            {(leave.employeeId?._id === user?._id || user?.role === 'visitor') && (
                              <button
                                type="button"
                                onClick={() => handleCancelLeave(leave._id)}
                                disabled={reviewingId === leave._id}
                                className="px-2 py-1 rounded text-[11px] font-medium bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-50 transition-colors cursor-pointer"
                                title="Cancel leave request"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 capitalize">{leave.status}</span>
                        )}
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Public Holidays Calendar */}
        <Card className="border-slate-200">
          <CardHeader className="border-b border-slate-100 pb-3 flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-sm font-semibold text-slate-900">Organization Holidays</CardTitle>
            {isManagerOrAdmin && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowHolidayModal(true)}
                className="h-7 px-2 text-[11px] gap-1"
              >
                <Plus className="h-3 w-3" />
                Add Holiday
              </Button>
            )}
          </CardHeader>
          <CardContent className="p-4 space-y-2.5 text-xs">
            {holidays.length === 0 ? (
              <p className="text-slate-400">No holidays configured.</p>
            ) : (
              holidays.map((h: any) => (
                <div key={h._id} className="p-3 bg-slate-50 border border-slate-200 rounded-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900">{h.name}</span>
                    <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 tabular-nums shrink-0">
                      0h Shift
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 mt-1 block">
                    {new Date(h.date).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Apply Leave / Work From Home Modal */}
      <Dialog open={showApplyModal} onOpenChange={setShowApplyModal}>
        <DialogHeader>
          <DialogTitle>Apply for Leave or Work From Home</DialogTitle>
          <DialogDescription>
            Submit a planned leave or Work From Home (WFH) request for manager approval. Leaves deduct from capacity while WFH keeps full remote availability.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleApplyLeave} className="space-y-4 py-4 text-xs">
          {error && (
            <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 text-red-700 rounded-md">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="font-medium text-slate-700 block mb-1">Request Type *</label>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-400"
            >
              <option value="wfh">Work From Home (WFH)</option>
              <option value="annual">Annual Paid Leave</option>
              <option value="casual">Casual Leave</option>
              <option value="sick">Sick Leave</option>
              <option value="unpaid">Unpaid Leave</option>
              <option value="maternity">Maternity Leave</option>
              <option value="paternity">Paternity Leave</option>
            </select>
            {leaveType === 'wfh' && (
              <p className="mt-1.5 text-[11px] text-[#2563EB]">
                Work From Home requests require manager/admin approval and preserve your 8.5h/day working capacity.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-medium text-slate-700 block mb-1">Start Date *</label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </div>

            <div>
              <label className="font-medium text-slate-700 block mb-1">End Date *</label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
            </div>
          </div>

          <div>
            <label className="font-medium text-slate-700 block mb-1">
              {leaveType === 'wfh' ? 'Reason / Remote Work Plan *' : 'Reason for Leave *'}
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                leaveType === 'wfh'
                  ? 'e.g. Working remotely on sprint API delivery & QA verification...'
                  : 'Reason for absence...'
              }
              className="w-full rounded-md border border-slate-200 p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-slate-400"
              required
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setShowApplyModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="default" isLoading={isSubmitting}>
              {leaveType === 'wfh' ? 'Submit WFH Request' : 'Submit Leave Request'}
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* Reject Confirmation Modal */}
      <Dialog open={!!rejectModalLeave} onOpenChange={(open) => !open && setRejectModalLeave(null)}>
        <DialogHeader>
          <DialogTitle className="text-red-600 flex items-center gap-2">
            <XCircle className="h-5 w-5 text-red-600" />
            <span>Reject Leave Request</span>
          </DialogTitle>
          <DialogDescription>
            Provide an optional reason for declining{' '}
            <strong className="text-slate-800">
              {rejectModalLeave?.employeeId?.firstName} {rejectModalLeave?.employeeId?.lastName}
            </strong>
            &apos;s {rejectModalLeave?.leaveType} leave ({rejectModalLeave?.totalDays} days).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4 text-xs">
          <div>
            <label className="font-medium text-slate-700 block mb-1">Rejection Note (Optional)</label>
            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Reason for declining or suggested alternate dates..."
              className="w-full rounded-md border border-slate-200 p-2.5 text-xs text-slate-900 focus:outline-none focus:ring-1 focus:ring-red-400"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setRejectModalLeave(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              isLoading={reviewingId === rejectModalLeave?._id}
              onClick={() => rejectModalLeave && handleReview(rejectModalLeave._id, 'rejected', reviewComment)}
            >
              Confirm Rejection
            </Button>
          </DialogFooter>
        </div>
      </Dialog>

      {/* Add Public Holiday Modal */}
      <Dialog open={showHolidayModal} onOpenChange={setShowHolidayModal}>
        <DialogHeader>
          <DialogTitle>Add Organization Holiday</DialogTitle>
          <DialogDescription>
            Public holidays automatically deduct 8.5h (8h 30m) from scheduled capacity across teams.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleAddHoliday} className="space-y-4 py-4 text-xs">
          <div>
            <label className="font-medium text-slate-700 block mb-1">Holiday Name *</label>
            <Input
              value={holidayName}
              onChange={(e) => setHolidayName(e.target.value)}
              placeholder="e.g. Republic Day / Year-End Shutdown"
              required
            />
          </div>
          <div>
            <label className="font-medium text-slate-700 block mb-1">Holiday Date *</label>
            <Input
              type="date"
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
              required
            />
          </div>
          <label className="flex items-center gap-2 text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={holidayRecurring}
              onChange={(e) => setHolidayRecurring(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Recurring yearly holiday</span>
          </label>
          <div>
            <label className="font-medium text-slate-700 block mb-1">Notes (Optional)</label>
            <Input
              value={holidayDesc}
              onChange={(e) => setHolidayDesc(e.target.value)}
              placeholder="Regional or company-wide holiday note"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setShowHolidayModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="success" isLoading={isSubmittingHoliday}>
              Save Holiday
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
