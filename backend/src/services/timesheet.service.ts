import mongoose from 'mongoose';
import { Timesheet, ITimesheet, TimesheetStatus } from '../models/Timesheet.js';
import { Task } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { NotificationService } from './notification.service.js';

export class TimesheetService {
  /**
   * Log or submit a timesheet entry
   */
  static async logTime(data: {
    employeeId: string;
    taskId: string;
    date: Date | string;
    hoursLogged: number;
    description: string;
    status?: TimesheetStatus;
    skipAssigneeCheck?: boolean;
  }): Promise<ITimesheet> {
    const task = await Task.findById(data.taskId);
    if (!task) throw new Error('Task not found');

    // Only allow assignee (unless visitor/admin evaluation mode) to log time
    if (!data.skipAssigneeCheck && task.assignee && task.assignee.toString() !== data.employeeId) {
      throw new Error('Only the assigned employee can log time on this task');
    }

    if (data.hoursLogged <= 0 || data.hoursLogged > 24) {
      throw new Error('Hours logged must be between 0.25 and 24 hours');
    }

    const entry = await Timesheet.create({
      employeeId: data.employeeId,
      taskId: task._id,
      projectId: task.project,
      date: new Date(data.date),
      hoursLogged: Math.round(data.hoursLogged * 10) / 10,
      description: data.description,
      status: data.status || 'submitted',
      submittedAt: new Date(),
    });

    return entry;
  }

  /**
   * Manager reviews and approves/rejects timesheet
   */
  static async reviewTimesheet(
    timesheetId: string,
    managerId: string,
    action: 'approved' | 'rejected',
    comment?: string
  ): Promise<ITimesheet> {
    const entry = await Timesheet.findById(timesheetId);
    if (!entry) throw new Error('Timesheet entry not found');

    if (entry.status !== 'submitted') {
      throw new Error(`Cannot review timesheet with status '${entry.status}'`);
    }

    entry.status = action;
    entry.approvedBy = new mongoose.Types.ObjectId(managerId);
    entry.approvalComment = comment;
    entry.approvedAt = new Date();
    await entry.save();

    // If approved, update Task actualHours and decrement remainingHours safely
    if (action === 'approved') {
      const task = await Task.findById(entry.taskId);
      if (task) {
        task.actualHours = (task.actualHours || 0) + entry.hoursLogged;
        task.remainingHours = Math.max(0, (task.estimatedHours || 0) - task.actualHours);
        await task.save();

        // Also update project spent hours
        await Project.findByIdAndUpdate(entry.projectId, {
          $inc: { spentHours: entry.hoursLogged },
        });
      }
    }

    // Send real-time notification to employee
    await NotificationService.createNotification({
      recipientId: entry.employeeId.toString(),
      type: 'timesheet_status',
      title: `Timesheet ${action === 'approved' ? 'Approved' : 'Rejected'}`,
      message: `Your timesheet of ${entry.hoursLogged}h for date ${new Date(entry.date).toISOString().split('T')[0]} was ${action}.${comment ? ` Note: "${comment}"` : ''}`,
      entityId: entry._id.toString(),
      entityType: 'timesheet',
    });

    return entry;
  }

  /**
   * Get timesheets with filters
   */
  static async getTimesheets(filters: {
    employeeId?: string;
    employeeIds?: string[];
    projectId?: string;
    taskId?: string;
    status?: TimesheetStatus;
    startDate?: Date | string;
    endDate?: Date | string;
    limit?: number;
    page?: number;
  }): Promise<{ entries: ITimesheet[]; total: number }> {
    const query: any = {};

    if (filters.employeeId) {
      query.employeeId = filters.employeeId;
    } else if (Array.isArray(filters.employeeIds) && filters.employeeIds.length > 0) {
      query.employeeId = { $in: filters.employeeIds };
    }
    if (filters.projectId) query.projectId = filters.projectId;
    if (filters.taskId) query.taskId = filters.taskId;
    if (filters.status) query.status = filters.status;

    if (filters.startDate || filters.endDate) {
      query.date = {};
      if (filters.startDate) query.date.$gte = new Date(filters.startDate);
      if (filters.endDate) query.date.$lte = new Date(filters.endDate);
    }

    const page = filters.page || 1;
    const limit = filters.limit || 50;
    const skip = (page - 1) * limit;

    const [entries, total] = await Promise.all([
      Timesheet.find(query)
        .populate('employeeId', 'firstName lastName email avatar title')
        .populate('taskId', 'title key estimatedHours actualHours status')
        .populate('projectId', 'title key')
        .sort({ date: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Timesheet.countDocuments(query),
    ]);

    return { entries: entries as any, total };
  }
}

