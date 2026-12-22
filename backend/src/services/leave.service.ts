import mongoose from 'mongoose';
import { Leave, ILeave, LeaveStatus, LeaveType } from '../models/Leave.js';
import { User } from '../models/User.js';
import { Organization } from '../models/Organization.js';
import { WorkingSchedule } from '../models/WorkingSchedule.js';
import { NotificationService } from './notification.service.js';
import { ENV } from '../config/env.js';

export class LeaveService {
  /**
   * Request leave with date overlap validation
   */
  static async requestLeave(data: {
    employeeId: string;
    organizationId: string;
    startDate: Date | string;
    endDate: Date | string;
    leaveType: LeaveType;
    reason: string;
  }): Promise<ILeave> {
    const start = new Date(data.startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(data.endDate);
    end.setHours(23, 59, 59, 999);

    if (start > end) {
      throw new Error('Start date must be before or equal to end date');
    }

    // Check for overlapping pending or approved leave
    const existing = await Leave.findOne({
      employeeId: data.employeeId,
      status: { $in: ['pending', 'approved'] },
      startDate: { $lte: end },
      endDate: { $gte: start },
    });

    if (existing) {
      throw new Error('A pending or approved leave request already exists for these dates');
    }

    const user = await User.findById(data.employeeId).lean();
    const resolvedOrgId = user?.organizationId || data.organizationId;
    const [customSchedule, org] = await Promise.all([
      WorkingSchedule.findOne({
        $or: [{ employeeId: data.employeeId }, { organizationId: resolvedOrgId, employeeId: null }],
      })
        .sort({ employeeId: -1 })
        .lean(),
      Organization.findById(resolvedOrgId).select('workingSchedule').lean(),
    ]);

    const workingDaysSet = new Set<number>(
      customSchedule?.workingDays ||
        (org?.workingSchedule?.workDays?.length ? org.workingSchedule.workDays : [1, 2, 3, 4, 5, 6])
    );

    // Calculate working days across schedule (default Mon-Sat = 6 days)
    let cur = new Date(start);
    let workDaysCount = 0;
    while (cur <= end) {
      const day = cur.getDay();
      if (workingDaysSet.has(day)) {
        workDaysCount++;
      }
      cur.setDate(cur.getDate() + 1);
    }

    const totalDays = Math.max(1, workDaysCount);
    const dailyHours =
      customSchedule?.dailyHours ||
      user?.workingHoursPerDay ||
      org?.workingSchedule?.standardDailyHours ||
      ENV.STANDARD_DAILY_HOURS;
    const totalHours = Math.round(totalDays * dailyHours * 10) / 10;

    const leave = await Leave.create({
      employeeId: user?._id || data.employeeId,
      organizationId: user?.organizationId || data.organizationId,
      startDate: start,
      endDate: end,
      leaveType: data.leaveType,
      reason: data.reason,
      status: 'pending',
      totalDays,
      totalHours,
    });

    // Corporate notification routing: Managers' requests notify Admins; Employees/Leads notify their Reporting Manager
    const typeLabel = data.leaveType === 'wfh' ? 'Work From Home (WFH)' : `${data.leaveType} leave`;
    const applicantName = user ? `${user.firstName} ${user.lastName}`.trim() : 'Team Member';
    const approverIds: string[] = [];
    if (user?.role === 'manager' || user?.role === 'admin') {
      const admins = await User.find({
        organizationId: user?.organizationId || data.organizationId,
        role: 'admin',
        isActive: true,
      })
        .select('_id')
        .lean();
      admins.forEach((a) => approverIds.push(a._id.toString()));
    } else if (user?.managerId) {
      approverIds.push(user.managerId.toString());
    } else {
      const mgrs = await User.find({
        organizationId: user?.organizationId || data.organizationId,
        role: { $in: ['manager', 'admin'] },
        isActive: true,
      })
        .select('_id')
        .limit(3)
        .lean();
      mgrs.forEach((m) => approverIds.push(m._id.toString()));
    }
    for (const approverId of approverIds) {
      if (approverId === (user?._id?.toString() || data.employeeId)) continue;
      NotificationService.createNotification({
        recipientId: approverId,
        type: 'leave_status',
        title: data.leaveType === 'wfh' ? 'New Work From Home Request' : 'New Leave Approval Request',
        message: `${applicantName} requested ${typeLabel} (${totalDays} day(s)) from ${start.toISOString().split('T')[0]} to ${end.toISOString().split('T')[0]}.`,
        entityId: leave._id.toString(),
        entityType: 'leave',
      }).catch(() => null);
    }

    return leave;
  }

  /**
   * Review leave (approve or reject)
   */
  static async reviewLeave(
    leaveId: string,
    reviewerId: string,
    action: 'approved' | 'rejected',
    comment?: string
  ): Promise<ILeave> {
    const leave = await Leave.findById(leaveId);
    if (!leave) throw new Error('Leave request not found');

    if (leave.status !== 'pending') {
      throw new Error(`Cannot review leave with status '${leave.status}'`);
    }

    leave.status = action;
    leave.reviewedBy = new mongoose.Types.ObjectId(reviewerId);
    leave.reviewComment = comment;
    leave.reviewedAt = new Date();
    await leave.save();

    // Dispatch real-time notification to employee
    const isWfh = leave.leaveType === 'wfh';
    await NotificationService.createNotification({
      recipientId: leave.employeeId.toString(),
      type: 'leave_status',
      title: `${isWfh ? 'Work From Home' : 'Leave'} Request ${action === 'approved' ? 'Approved' : 'Rejected'}`,
      message: `Your ${isWfh ? 'Work From Home (WFH)' : `${leave.leaveType} leave`} request for ${new Date(leave.startDate).toISOString().split('T')[0]} to ${new Date(leave.endDate).toISOString().split('T')[0]} was ${action}.${comment ? ` Note: "${comment}"` : ''}`,
      entityId: leave._id.toString(),
      entityType: 'leave',
    });

    return leave;
  }

  /**
   * Cancel pending leave
   */
  static async cancelLeave(leaveId: string, employeeId: string): Promise<ILeave> {
    const leave = await Leave.findOne({ _id: leaveId, employeeId });
    if (!leave) throw new Error('Leave request not found');

    if (leave.status !== 'pending') {
      throw new Error('Only pending leave requests can be cancelled');
    }

    leave.status = 'cancelled';
    await leave.save();
    return leave;
  }

  /**
   * List leaves with filters
   */
  static async getLeaves(filters: {
    employeeId?: string;
    employeeIds?: string[];
    organizationId?: string;
    status?: LeaveStatus;
    startDate?: Date | string;
    endDate?: Date | string;
  }): Promise<ILeave[]> {
    const query: any = {};
    if (Array.isArray(filters.employeeIds)) {
      if (filters.employeeId) {
        query.employeeId = filters.employeeIds.includes(filters.employeeId)
          ? filters.employeeId
          : { $in: [] };
      } else {
        query.employeeId = { $in: filters.employeeIds };
      }
    } else if (filters.employeeId) {
      query.employeeId = filters.employeeId;
    }
    if (filters.organizationId) query.organizationId = filters.organizationId;
    if (filters.status) query.status = filters.status;

    if (filters.startDate || filters.endDate) {
      if (filters.startDate && filters.endDate) {
        query.startDate = { $lte: new Date(filters.endDate) };
        query.endDate = { $gte: new Date(filters.startDate) };
      }
    }

    return Leave.find(query)
      .populate({
        path: 'employeeId',
        select: 'firstName lastName email avatar title role managerId departmentId',
        populate: { path: 'managerId', select: 'firstName lastName' },
      })
      .populate('reviewedBy', 'firstName lastName email')
      .sort({ startDate: -1 })
      .lean() as any;
  }
}

