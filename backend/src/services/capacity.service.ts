import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Leave } from '../models/Leave.js';
import { Holiday } from '../models/Holiday.js';
import { WorkingSchedule } from '../models/WorkingSchedule.js';
import { Organization } from '../models/Organization.js';
import { Task } from '../models/Task.js';
import { ENV } from '../config/env.js';

export interface DailyCapacityBreakdown {
  date: string; // YYYY-MM-DD
  dayOfWeek: number; // 0=Sun, 1=Mon, ..., 6=Sat
  scheduledHours: number;
  leaveHours: number;
  leaveType?: string;
  holidayHours: number;
  holidayName?: string;
  availableCapacityHours: number;
  plannedTaskHours: number;
  utilizationPercentage: number;
}

export interface CapacityResult {
  employeeId: string;
  employeeName: string;
  startDate: string;
  endDate: string;
  totalWorkingDays: number;
  scheduledHours: number;
  leaveHours: number;
  holidayHours: number;
  availableCapacityHours: number;
  plannedHours: number;
  actualLoggedHours: number;
  utilizationPercentage: number;
  dailyBreakdown: DailyCapacityBreakdown[];
}

export function formatLocalDate(date: Date | string): string {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface TaskDailyAllocation {
  task: any;
  effStart: Date;
  effEnd: Date;
  perWorkDayHours: number;
  isOverdueCarryover: boolean;
}

/**
 * Compute an active task's effective daily distribution across working days.
 * Unfinished overdue tasks roll forward onto current working days starting at windowStart.
 */
export function buildTaskDailyAllocation(
  task: any,
  windowStart: Date,
  workingDaysSet: Set<number>,
  holidayDates: Set<string>,
  fallbackDailyHours = 8.5
): TaskDailyAllocation | null {
  const hoursToDistribute =
    task.remainingHours !== undefined && task.remainingHours !== null
      ? Number(task.remainingHours)
      : Number(task.estimatedHours ?? fallbackDailyHours);

  if (hoursToDistribute <= 0) return null;

  const rawStart = new Date(task.startDate || windowStart);
  rawStart.setHours(0, 0, 0, 0);
  const rawDue = new Date(task.dueDate || windowStart);
  rawDue.setHours(23, 59, 59, 999);

  const isOverdueCarryover = rawDue < windowStart;

  const effStart = isOverdueCarryover ? new Date(windowStart) : rawStart;
  effStart.setHours(0, 0, 0, 0);

  const effEnd = isOverdueCarryover
    ? new Date(windowStart.getFullYear(), windowStart.getMonth(), windowStart.getDate() + 5, 23, 59, 59, 999)
    : rawDue;

  let workingDayCount = 0;
  const cursor = new Date(effStart);
  while (cursor <= effEnd) {
    if (workingDaysSet.has(cursor.getDay()) && !holidayDates.has(formatLocalDate(cursor))) {
      workingDayCount += 1;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  const calendarDays = Math.max(
    1,
    Math.round((effEnd.getTime() - effStart.getTime()) / (1000 * 60 * 60 * 24)) + 1
  );
  const divisor = workingDayCount > 0 ? workingDayCount : calendarDays;

  return {
    task,
    effStart,
    effEnd,
    perWorkDayHours: hoursToDistribute / divisor,
    isOverdueCarryover,
  };
}

export class CapacityService {
  /**
   * Calculate exact capacity and breakdown for an employee over a specific date range.
   * Handles multi-day leaves, holidays, deduplication, and zero-capacity days safely.
   */
  static async calculateCapacity(
    employeeId: string | mongoose.Types.ObjectId,
    startDateInput: Date | string,
    endDateInput: Date | string
  ): Promise<CapacityResult> {
    const user = await User.findById(employeeId).lean();
    if (!user) {
      throw new Error(`Employee with ID ${employeeId} not found`);
    }

    const start = new Date(startDateInput);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDateInput);
    end.setHours(23, 59, 59, 999);

    if (start > end) {
      throw new Error('Start date must be before or equal to end date');
    }

    // High-performance parallel queries for schedule, org defaults, leaves, holidays, and active tasks
    const [customSchedule, org, approvedLeaves, holidays, activeTasks] = await Promise.all([
      WorkingSchedule.findOne({
        $or: [{ employeeId: user._id }, { organizationId: user.organizationId, employeeId: null }],
      })
        .sort({ employeeId: -1 }) // Specific employee schedule takes precedence
        .lean(),
      Organization.findById(user.organizationId).select('workingSchedule').lean(),
      Leave.find({
        employeeId: user._id,
        status: 'approved',
        startDate: { $lte: end },
        endDate: { $gte: start },
      }).lean(),
      Holiday.find({
        organizationId: user.organizationId,
        date: { $gte: start, $lte: end },
        $or: [{ centreId: null }, { centreId: user.centreId }],
      }).lean(),
      Task.find({
        assignee: user._id,
        status: { $in: ['todo', 'in_progress', 'under_review', 'blocked'] },
        startDate: { $lte: end },
      })
        .select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory')
        .lean(),
    ]);

    const standardDailyHours =
      customSchedule?.dailyHours ||
      user.workingHoursPerDay ||
      org?.workingSchedule?.standardDailyHours ||
      ENV.STANDARD_DAILY_HOURS;
    const defaultWorkDays = org?.workingSchedule?.workDays?.length
      ? org.workingSchedule.workDays
      : [1, 2, 3, 4, 5, 6];
    const workingDaysSet = new Set<number>(customSchedule?.workingDays || defaultWorkDays); // Mon-Sat (6 days) default

    // Map holidays by YYYY-MM-DD (local calendar date)
    const holidayMap = new Map<string, string>();
    const holidayDates = new Set<string>();
    for (const h of holidays) {
      const dStr = formatLocalDate(h.date);
      holidayMap.set(dStr, h.name);
      holidayDates.add(dStr);
    }

    const taskAllocations = activeTasks
      .map((t) =>
        buildTaskDailyAllocation(t, start, workingDaysSet, holidayDates, standardDailyHours)
      )
      .filter((a): a is TaskDailyAllocation => a !== null);

    // Build day-by-day capacity breakdown
    const dailyBreakdown: DailyCapacityBreakdown[] = [];
    let cur = new Date(start);
    let totalScheduledHours = 0;
    let totalLeaveHours = 0;
    let totalHolidayHours = 0;
    let totalAvailableCapacity = 0;
    let totalPlannedHours = 0;
    let totalWorkingDays = 0;

    while (cur <= end) {
      const dateStr = formatLocalDate(cur);
      const dayOfWeek = cur.getDay(); // 0 = Sunday
      const isWorkDay = workingDaysSet.has(dayOfWeek);

      let dayScheduled = isWorkDay ? standardDailyHours : 0;
      let dayLeave = 0;
      let dayLeaveType: string | undefined = undefined;
      let dayHoliday = 0;
      let dayHolidayName: string | undefined = undefined;

      if (isWorkDay) {
        totalWorkingDays += 1;
        totalScheduledHours += dayScheduled;

        // Check holiday first
        if (holidayMap.has(dateStr)) {
          dayHoliday = standardDailyHours;
          dayHolidayName = holidayMap.get(dateStr);
          totalHolidayHours += dayHoliday;
        }

        // Check approved leave for this date
        const matchingLeave = approvedLeaves.find((l) => {
          const lStart = new Date(l.startDate);
          lStart.setHours(0, 0, 0, 0);
          const lEnd = new Date(l.endDate);
          lEnd.setHours(23, 59, 59, 999);
          return cur >= lStart && cur <= lEnd;
        });

        if (matchingLeave) {
          if (matchingLeave.leaveType === 'wfh') {
            // WFH keeps full scheduled remote working capacity (no hours deducted)
            dayLeaveType = dayHoliday === 0 ? 'wfh' : 'wfh (coincides with holiday)';
          } else if (dayHoliday === 0) {
            // Regular leave: if already a holiday, do not double-count leave hours
            dayLeave = standardDailyHours;
            dayLeaveType = matchingLeave.leaveType;
            totalLeaveHours += dayLeave;
          } else {
            // Document leave coincided with holiday
            dayLeaveType = `${matchingLeave.leaveType} (coincides with holiday)`;
          }
        }
      }

      // Available Capacity = Scheduled Working Hours - Approved Leave Hours - Holiday Hours
      const availableCapacityHours = Math.max(0, dayScheduled - dayLeave - dayHoliday);
      totalAvailableCapacity += availableCapacityHours;

      // Estimate daily distributed planned task hours across working days (non-holiday)
      let dailyPlannedHours = 0;
      if (isWorkDay && dayHoliday === 0) {
        for (const alloc of taskAllocations) {
          if (cur >= alloc.effStart && cur <= alloc.effEnd) {
            dailyPlannedHours += alloc.perWorkDayHours;
          }
        }
      }

      dailyPlannedHours = Math.round(dailyPlannedHours * 10) / 10;
      totalPlannedHours += dailyPlannedHours;
      const dailyUtil =
        availableCapacityHours > 0
          ? Math.round((dailyPlannedHours / availableCapacityHours) * 1000) / 10
          : dayLeave > 0 && dailyPlannedHours > 0
          ? 100
          : 0;

      dailyBreakdown.push({
        date: dateStr,
        dayOfWeek,
        scheduledHours: dayScheduled,
        leaveHours: dayLeave,
        leaveType: dayLeaveType,
        holidayHours: dayHoliday,
        holidayName: dayHolidayName,
        availableCapacityHours,
        plannedTaskHours: dailyPlannedHours,
        utilizationPercentage: dailyUtil,
      });

      // Advance one day
      cur.setDate(cur.getDate() + 1);
    }

    // Total actual logged hours from active tasks in this period (planned hours reflect window allocation)
    let totalActualLoggedHours = 0;
    for (const t of activeTasks) {
      totalActualLoggedHours += t.actualHours || 0;
    }

    const overallUtilization =
      totalAvailableCapacity > 0
        ? Math.round((totalPlannedHours / totalAvailableCapacity) * 1000) / 10
        : totalPlannedHours > 0
        ? 100
        : 0;

    return {
      employeeId: user._id.toString(),
      employeeName: `${user.firstName} ${user.lastName}`,
      startDate: formatLocalDate(start),
      endDate: formatLocalDate(end),
      totalWorkingDays,
      scheduledHours: totalScheduledHours,
      leaveHours: totalLeaveHours,
      holidayHours: totalHolidayHours,
      availableCapacityHours: totalAvailableCapacity,
      plannedHours: Math.round(totalPlannedHours * 10) / 10,
      actualLoggedHours: Math.round(totalActualLoggedHours * 10) / 10,
      utilizationPercentage: overallUtilization,
      dailyBreakdown,
    };
  }
}

