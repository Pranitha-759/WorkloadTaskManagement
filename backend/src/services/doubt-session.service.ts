import mongoose from 'mongoose';
import { DoubtSession } from '../models/DoubtSession.js';
import { User } from '../models/User.js';
import { EmployeeSkill } from '../models/EmployeeSkill.js';
import '../models/Skill.js';
import { CapacityService } from './capacity.service.js';
import { WorkloadService } from './workload.service.js';
import { NotificationService } from './notification.service.js';
import { memoryCache } from '../utils/cache.js';

const STANDARD_SLOTS = ['10:00 AM', '11:30 AM', '02:00 PM', '03:30 PM', '05:00 PM'];

export function getRecognitionBadge(points: number, completedSessions: number): string {
  if (points >= 150) return 'Principal Mentor';
  if (points >= 75) return 'Gold Mentor';
  if (points >= 25) return 'Recognized Mentor';
  if (completedSessions > 0) return 'Active Helper';
  return 'Skilled Expert';
}

export function extractStarRating(session: { rating?: number; npsScore?: number }): number | null {
  if (typeof session.rating === 'number' && session.rating >= 1) {
    return Math.min(5, Math.max(1, Math.round(session.rating * 10) / 10));
  }
  if (typeof session.npsScore === 'number') {
    if (session.npsScore > 5) {
      return Math.min(5, Math.max(1, Math.round((session.npsScore / 2) * 10) / 10));
    }
    return Math.min(5, Math.max(1, session.npsScore));
  }
  return null;
}

export class DoubtSessionService {
  /**
   * List higher-position & skilled mentors along with live single-day capacity availability and ratings
   */
  static async getAvailableMentors(params: {
    organizationId: string;
    requesterId?: string;
    date?: string;
    skillId?: string;
    search?: string;
    availableOnly?: boolean;
  }) {
    const targetDate = params.date ? new Date(params.date) : new Date();
    const dayStart = new Date(targetDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(targetDate);
    dayEnd.setHours(23, 59, 59, 999);

    const [users, allEmpSkills, daySessions] = await Promise.all([
      User.find({
        organizationId: params.organizationId,
        isActive: true,
        role: { $in: ['admin', 'manager', 'lead', 'employee'] },
      })
        .populate('departmentId', 'name')
        .populate('centreId', 'name')
        .lean(),
      EmployeeSkill.find({}).populate('skillId', 'name category').lean(),
      DoubtSession.find({
        organizationId: params.organizationId,
        scheduledDate: { $gte: dayStart, $lte: dayEnd },
        status: { $in: ['requested', 'confirmed'] },
      })
        .select('mentorId timeSlot')
        .lean(),
    ]);

    const skillsByUser = new Map<string, any[]>();
    for (const es of allEmpSkills) {
      const uid = es.employeeId.toString();
      if (!skillsByUser.has(uid)) skillsByUser.set(uid, []);
      skillsByUser.get(uid)!.push(es);
    }

    const bookedSlotsByMentor = new Map<string, Set<string>>();
    for (const s of daySessions) {
      const mid = s.mentorId.toString();
      if (!bookedSlotsByMentor.has(mid)) bookedSlotsByMentor.set(mid, new Set());
      bookedSlotsByMentor.get(mid)!.add(s.timeSlot);
    }

    const searchLower = (params.search || '').trim().toLowerCase();
    const candidates: { user: any; uSkills: any[]; fullName: string }[] = [];

    for (const u of users) {
      const uid = u._id.toString();
      if (params.requesterId && uid === params.requesterId) {
        continue;
      }

      const uSkills = (skillsByUser.get(uid) || [])
        .filter((es) => es.skillId)
        .sort((a, b) => (b.proficiency || 0) - (a.proficiency || 0));

      const isHigherPosition = ['admin', 'manager', 'lead'].includes(u.role);
      const isSkilledEmployee = uSkills.some((es) => (es.proficiency || 0) >= 3);

      if (!isHigherPosition && !isSkilledEmployee) {
        continue;
      }

      if (
        params.skillId &&
        !uSkills.some((es) => (es.skillId?._id || es.skillId).toString() === params.skillId)
      ) {
        continue;
      }

      const fullName = `${u.firstName} ${u.lastName}`.trim();
      if (searchLower) {
        const matchesName = fullName.toLowerCase().includes(searchLower);
        const matchesTitle = (u.title || '').toLowerCase().includes(searchLower);
        const matchesDept = ((u.departmentId as any)?.name || '').toLowerCase().includes(searchLower);
        const matchesSkill = uSkills.some((es) =>
          String(es.skillId?.name || '')
            .toLowerCase()
            .includes(searchLower)
        );
        if (!matchesName && !matchesTitle && !matchesDept && !matchesSkill) {
          continue;
        }
      }

      candidates.push({ user: u, uSkills, fullName });
    }

    // Single batched heatmap query across all candidate mentors (5 parallel DB queries total vs N*5 sequential queries)
    const candidateIds = candidates.map((c) => c.user._id.toString());
    const heatmap =
      candidateIds.length > 0
        ? await WorkloadService.getWorkloadHeatmap({
            organizationId: params.organizationId,
            userIds: candidateIds,
            startDate: dayStart,
            endDate: dayEnd,
          })
        : { rows: [] };

    const cellByUserId = new Map<string, any>();
    for (const row of heatmap.rows) {
      if (row.cells[0]) {
        cellByUserId.set(row.employeeId, row.cells[0]);
      }
    }

    const results: any[] = [];

    for (const { user: u, uSkills, fullName } of candidates) {
      const uid = u._id.toString();
      const cell = cellByUserId.get(uid);
      const scheduledHours = cell?.scheduledHours ?? 0;
      const holidayHours = cell?.holiday ? scheduledHours : 0;
      const availableCapacityHours = cell?.availableCapacityHours ?? 0;
      const leaveHours =
        cell?.leave && cell.leave !== 'wfh'
          ? Math.max(0, scheduledHours - availableCapacityHours - holidayHours)
          : 0;
      const plannedTaskHours = cell?.plannedHours ?? 0;
      const utilizationPercentage = cell?.utilizationPercentage ?? 0;

      const dayCap = {
        scheduledHours,
        leaveHours,
        holidayHours,
        availableCapacityHours,
        plannedTaskHours,
        utilizationPercentage,
      };

      const freeHours = Math.max(
        0,
        Math.round((dayCap.availableCapacityHours - dayCap.plannedTaskHours) * 10) / 10
      );
      const bookedSlots = Array.from(bookedSlotsByMentor.get(uid) || []);
      const openSlots = STANDARD_SLOTS.filter((slot) => !bookedSlots.includes(slot));

      let availabilityStatus:
        | 'Available'
        | 'Limited Availability'
        | 'At Capacity'
        | 'On Leave'
        | 'Holiday'
        | 'Non-Working Day'
        | 'Paused' = 'Available';

      if (u.isAvailableForDoubts === false) {
        availabilityStatus = 'Paused';
      } else if (dayCap.holidayHours > 0) {
        availabilityStatus = 'Holiday';
      } else if (dayCap.leaveHours > 0 && dayCap.availableCapacityHours <= 0) {
        availabilityStatus = 'On Leave';
      } else if (dayCap.scheduledHours <= 0) {
        availabilityStatus = 'Non-Working Day';
      } else if (dayCap.utilizationPercentage >= 100 || openSlots.length === 0) {
        availabilityStatus = 'At Capacity';
      } else if (dayCap.utilizationPercentage >= 80 || freeHours < 1.5) {
        availabilityStatus = 'Limited Availability';
      }

      const isAvailableNow =
        u.isAvailableForDoubts !== false &&
        dayCap.availableCapacityHours > 0 &&
        dayCap.utilizationPercentage < 100 &&
        openSlots.length > 0;

      if (params.availableOnly && !isAvailableNow) {
        continue;
      }

      const completedSessions = u.doubtSessionsCompleted || 0;
      const recognitionPoints = u.mentorRecognitionPoints || 0;
      const rawAvg = u.mentorAvgRating || 0;
      const normalizedAvg =
        rawAvg > 5 ? Math.round((rawAvg / 2) * 10) / 10 : Math.round(rawAvg * 10) / 10;

      results.push({
        _id: uid,
        firstName: u.firstName,
        lastName: u.lastName,
        fullName,
        email: u.email,
        role: u.role,
        title: u.title,
        avatar: u.avatar,
        departmentName: (u.departmentId as any)?.name || 'General',
        centreName: (u.centreId as any)?.name || 'Main Centre',
        isAvailableNow,
        isAvailableForDoubts: u.isAvailableForDoubts !== false,
        availabilityStatus,
        freeHours,
        availableCapacityHours: dayCap.availableCapacityHours,
        plannedTaskHours: dayCap.plannedTaskHours,
        dailyUtilization: dayCap.utilizationPercentage,
        openSlots,
        bookedSlots,
        skills: uSkills.map((es) => ({
          skillId: es.skillId._id?.toString(),
          name: es.skillId.name,
          category: es.skillId.category,
          proficiency: es.proficiency,
        })),
        ratingStats: {
          avgRating: normalizedAvg,
          completedSessions,
          recognitionPoints,
          recognitionBadge: getRecognitionBadge(recognitionPoints, completedSessions),
        },
      });
    }

    const roleWeight: Record<string, number> = { admin: 4, manager: 3, lead: 2, employee: 1 };
    results.sort((a, b) => {
      if (a.isAvailableNow !== b.isAvailableNow) return a.isAvailableNow ? -1 : 1;
      if (a.ratingStats.recognitionPoints !== b.ratingStats.recognitionPoints) {
        return b.ratingStats.recognitionPoints - a.ratingStats.recognitionPoints;
      }
      if (a.ratingStats.avgRating !== b.ratingStats.avgRating) {
        return b.ratingStats.avgRating - a.ratingStats.avgRating;
      }
      if ((roleWeight[a.role] || 0) !== (roleWeight[b.role] || 0)) {
        return (roleWeight[b.role] || 0) - (roleWeight[a.role] || 0);
      }
      return b.freeHours - a.freeHours;
    });

    return {
      date: dayStart.toISOString().split('T')[0],
      slots: STANDARD_SLOTS,
      mentors: results,
    };
  }

  /**
   * Recompute authoritative 5-star rating & Recognition score on Mentor User document
   */
  static async recomputeMentorNpsStats(mentorId: string) {
    const completedSessions = await DoubtSession.find({
      mentorId,
      status: 'completed',
    }).lean();

    const completedCount = completedSessions.length;
    const starRatings = completedSessions
      .map((s) => extractStarRating(s))
      .filter((r): r is number => r !== null);

    const sumStars = starRatings.reduce((acc, r) => acc + r, 0);
    const avgRating =
      starRatings.length > 0 ? Math.round((sumStars / starRatings.length) * 10) / 10 : 0;
    const recognitionPoints = Math.round(completedCount * 10 + sumStars * 5);

    await User.findByIdAndUpdate(mentorId, {
      $set: {
        doubtSessionsCompleted: completedCount,
        mentorAvgRating: avgRating,
        mentorRecognitionPoints: recognitionPoints,
      },
    });

    memoryCache.flush();

    return {
      completedSessions: completedCount,
      ratedSessions: starRatings.length,
      avgRating,
      recognitionPoints,
      recognitionBadge: getRecognitionBadge(recognitionPoints, completedCount),
    };
  }

  /**
   * Book a new doubt-clearing session with an available mentor
   */
  static async bookSession(data: {
    organizationId: string;
    requesterId: string;
    mentorId: string;
    skillId?: string;
    taskId?: string;
    topic: string;
    doubtDescription: string;
    scheduledDate: string;
    timeSlot: string;
    durationMinutes?: number;
    meetingMode?: 'online' | 'in_person';
  }) {
    if (data.requesterId === data.mentorId) {
      throw new Error('You cannot book a doubt session with yourself.');
    }

    const [requester, mentor] = await Promise.all([
      User.findById(data.requesterId).lean(),
      User.findById(data.mentorId).lean(),
    ]);

    if (!mentor || !mentor.isActive) {
      throw new Error('Selected mentor account is not available.');
    }
    if (mentor.isAvailableForDoubts === false) {
      throw new Error(`${mentor.firstName} ${mentor.lastName} has paused doubt session mentoring.`);
    }

    const dateObj = new Date(data.scheduledDate);
    const dayStart = new Date(dateObj);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dateObj);
    dayEnd.setHours(23, 59, 59, 999);

    const cap = await CapacityService.calculateCapacity(mentor._id, dayStart, dayEnd);
    const dayCap = cap.dailyBreakdown[0];
    if (!dayCap || dayCap.availableCapacityHours <= 0) {
      throw new Error(
        `${mentor.firstName} ${mentor.lastName} is not available on ${dayStart.toISOString().split('T')[0]} (leave, holiday, or non-working day).`
      );
    }

    const conflict = await DoubtSession.findOne({
      mentorId: mentor._id,
      scheduledDate: { $gte: dayStart, $lte: dayEnd },
      timeSlot: data.timeSlot,
      status: { $in: ['requested', 'confirmed'] },
    }).lean();

    if (conflict) {
      throw new Error(
        `${mentor.firstName} ${mentor.lastName} already has a doubt session booked at ${data.timeSlot} on that date.`
      );
    }

    const created = await DoubtSession.create({
      organizationId: data.organizationId,
      requesterId: data.requesterId,
      mentorId: data.mentorId,
      ...(data.skillId ? { skillId: data.skillId } : {}),
      ...(data.taskId ? { taskId: data.taskId } : {}),
      topic: data.topic.trim(),
      doubtDescription: data.doubtDescription.trim(),
      scheduledDate: dayStart,
      timeSlot: data.timeSlot,
      durationMinutes: data.durationMinutes || 30,
      meetingMode: data.meetingMode || 'online',
      status: 'requested',
    });

    const reqName = requester
      ? `${requester.firstName} ${requester.lastName}`.trim()
      : 'Team Member';

    await NotificationService.createNotification({
      recipientId: mentor._id.toString(),
      type: 'system',
      title: `New Doubt Session Booked: ${created.topic}`,
      message: `${reqName} booked a ${created.durationMinutes}m doubt session on ${dayStart.toISOString().split('T')[0]} at ${created.timeSlot}.`,
      entityId: created._id.toString(),
      entityType: 'user',
    });

    memoryCache.flush();

    return DoubtSession.findById(created._id)
      .populate('requesterId', 'firstName lastName email title role avatar')
      .populate('mentorId', 'firstName lastName email title role avatar mentorAvgRating mentorRecognitionPoints doubtSessionsCompleted')
      .populate('skillId', 'name category')
      .populate('taskId', 'key title')
      .lean();
  }

  /**
   * List doubt sessions relevant to the current user (normalize legacy ratings to 1-5 stars)
   */
  static async listSessions(params: {
    organizationId: string;
    userId: string;
    userRole: string;
  }) {
    const query: any = { organizationId: params.organizationId };
    if (!['admin', 'visitor'].includes(params.userRole)) {
      query.$or = [{ requesterId: params.userId }, { mentorId: params.userId }];
    }

    const list = await DoubtSession.find(query)
      .populate('requesterId', 'firstName lastName email title role avatar')
      .populate(
        'mentorId',
        'firstName lastName email title role avatar mentorAvgRating mentorRecognitionPoints doubtSessionsCompleted'
      )
      .populate('skillId', 'name category')
      .populate('taskId', 'key title')
      .sort({ scheduledDate: -1, createdAt: -1 })
      .lean();

    return list.map((s: any) => ({
      ...s,
      rating: extractStarRating(s),
      feedback: s.feedback || s.npsFeedback || undefined,
    }));
  }

  /**
   * Confirm, complete, or cancel a doubt session
   */
  static async updateSessionStatus(params: {
    sessionId: string;
    actorId: string;
    actorRole: string;
    status: 'confirmed' | 'completed' | 'cancelled';
    mentorNotes?: string;
    meetingLink?: string;
  }) {
    const session = await DoubtSession.findById(params.sessionId);
    if (!session) throw new Error('Doubt session not found.');

    const isMentor = session.mentorId.toString() === params.actorId;
    const isRequester = session.requesterId.toString() === params.actorId;
    const isPrivileged = ['admin', 'manager', 'visitor'].includes(params.actorRole);

    if (!isMentor && !isRequester && !isPrivileged) {
      throw new Error('You do not have permission to update this doubt session.');
    }
    if (params.status === 'confirmed' && !isMentor && !isPrivileged) {
      throw new Error('Only the assigned mentor can confirm this session.');
    }

    session.status = params.status;
    if (params.mentorNotes !== undefined) {
      session.mentorNotes = params.mentorNotes.trim();
    }
    if (params.meetingLink !== undefined) {
      session.meetingLink = params.meetingLink.trim();
    }
    if (params.status === 'completed') {
      session.completedAt = new Date();
    }

    await session.save();

    if (params.status === 'completed') {
      await DoubtSessionService.recomputeMentorNpsStats(session.mentorId.toString());
      await NotificationService.createNotification({
        recipientId: session.requesterId.toString(),
        type: 'system',
        title: `Doubt Session Completed — Give Rating`,
        message: `Your session "${session.topic}" is marked complete. Rate your mentor (1–5 stars) to recognize their help!`,
        entityId: session._id.toString(),
        entityType: 'user',
      });
    } else if (params.status === 'confirmed') {
      await NotificationService.createNotification({
        recipientId: session.requesterId.toString(),
        type: 'system',
        title: `Doubt Session Confirmed: ${session.topic}`,
        message: `Your doubt session at ${session.timeSlot} has been confirmed by your mentor.`,
        entityId: session._id.toString(),
        entityType: 'user',
      });
    } else if (params.status === 'cancelled') {
      const targetUserId = isRequester ? session.mentorId.toString() : session.requesterId.toString();
      await NotificationService.createNotification({
        recipientId: targetUserId,
        type: 'system',
        title: `Doubt Session Cancelled: ${session.topic}`,
        message: `The doubt session scheduled for ${session.timeSlot} was cancelled.`,
        entityId: session._id.toString(),
        entityType: 'user',
      });
    }

    memoryCache.flush();

    return DoubtSession.findById(session._id)
      .populate('requesterId', 'firstName lastName email title role avatar')
      .populate(
        'mentorId',
        'firstName lastName email title role avatar mentorAvgRating mentorRecognitionPoints doubtSessionsCompleted'
      )
      .populate('skillId', 'name category')
      .populate('taskId', 'key title')
      .lean();
  }

  /**
   * Submit 1-5 star rating after a doubt session is completed and recognize the skilled mentor
   */
  static async submitNpsRating(params: {
    sessionId: string;
    actorId: string;
    actorRole: string;
    rating?: number;
    feedback?: string;
    npsScore?: number;
    npsFeedback?: string;
  }) {
    const session = await DoubtSession.findById(params.sessionId);
    if (!session) throw new Error('Doubt session not found.');

    if (session.status !== 'completed') {
      throw new Error('Rating can only be submitted after the doubt session is marked completed.');
    }

    const isRequester = session.requesterId.toString() === params.actorId;
    const isAdminOrVisitor = ['admin', 'visitor'].includes(params.actorRole);
    if (!isRequester && !isAdminOrVisitor) {
      throw new Error('Only the person who booked the doubt session can submit its rating.');
    }

    let starValue = 5;
    if (typeof params.rating === 'number') {
      starValue = Math.min(5, Math.max(1, Math.round(params.rating)));
    } else if (typeof params.npsScore === 'number') {
      starValue =
        params.npsScore > 5
          ? Math.min(5, Math.max(1, Math.round((params.npsScore / 2) * 10) / 10))
          : Math.min(5, Math.max(1, params.npsScore));
    }

    const cleanFeedback = (params.feedback ?? params.npsFeedback ?? '').trim();

    session.rating = starValue;
    if (cleanFeedback) {
      session.feedback = cleanFeedback;
    }
    session.ratedAt = new Date();
    await session.save();

    const updatedStats = await DoubtSessionService.recomputeMentorNpsStats(
      session.mentorId.toString()
    );

    await NotificationService.createNotification({
      recipientId: session.mentorId.toString(),
      type: 'system',
      title: `Mentor Recognition Received (${starValue}/5 ★)`,
      message: `Your doubt session "${session.topic}" earned a ${starValue}/5 rating. Your average rating is now ${updatedStats.avgRating}/5 (${updatedStats.recognitionPoints} pts · ${updatedStats.recognitionBadge}).`,
      entityId: session._id.toString(),
      entityType: 'user',
    });

    const populated: any = await DoubtSession.findById(session._id)
      .populate('requesterId', 'firstName lastName email title role avatar')
      .populate(
        'mentorId',
        'firstName lastName email title role avatar mentorAvgRating mentorRecognitionPoints doubtSessionsCompleted'
      )
      .populate('skillId', 'name category')
      .populate('taskId', 'key title')
      .lean();

    return {
      session: {
        ...populated,
        rating: extractStarRating(populated),
        feedback: populated?.feedback || populated?.npsFeedback,
      },
      mentorStats: updatedStats,
    };
  }

  /**
   * Recognition Leaderboard ranking skilled mentors by rating & sessions cleared
   */
  static async getLeaderboard(organizationId: string) {
    const [users, empSkills] = await Promise.all([
      User.find({
        organizationId,
        isActive: true,
        role: { $in: ['admin', 'manager', 'lead', 'employee'] },
      })
        .populate('departmentId', 'name')
        .lean(),
      EmployeeSkill.find({}).populate('skillId', 'name category').lean(),
    ]);

    const skillsByUser = new Map<string, string[]>();
    for (const es of empSkills) {
      const uid = es.employeeId.toString();
      if (!skillsByUser.has(uid)) skillsByUser.set(uid, []);
      if ((es as any).skillId?.name) {
        skillsByUser.get(uid)!.push((es as any).skillId.name);
      }
    }

    const ranked = users
      .filter((u) => {
        const hasSessions = (u.doubtSessionsCompleted || 0) > 0;
        const isSeniorOrSkilled =
          ['admin', 'manager', 'lead'].includes(u.role) || (skillsByUser.get(u._id.toString())?.length || 0) > 0;
        return hasSessions || isSeniorOrSkilled;
      })
      .map((u) => {
        const completed = u.doubtSessionsCompleted || 0;
        const points = u.mentorRecognitionPoints || 0;
        const rawAvg = u.mentorAvgRating || 0;
        const avgRating =
          rawAvg > 5 ? Math.round((rawAvg / 2) * 10) / 10 : Math.round(rawAvg * 10) / 10;
        return {
          _id: u._id.toString(),
          fullName: `${u.firstName} ${u.lastName}`.trim(),
          role: u.role,
          title: u.title,
          avatar: u.avatar,
          departmentName: (u.departmentId as any)?.name || 'General',
          skills: (skillsByUser.get(u._id.toString()) || []).slice(0, 5),
          completedSessions: completed,
          avgRating,
          recognitionPoints: points,
          recognitionBadge: getRecognitionBadge(points, completed),
          isAvailableForDoubts: u.isAvailableForDoubts !== false,
        };
      })
      .sort((a, b) => {
        if (b.recognitionPoints !== a.recognitionPoints) return b.recognitionPoints - a.recognitionPoints;
        if (b.avgRating !== a.avgRating) return b.avgRating - a.avgRating;
        return b.completedSessions - a.completedSessions;
      });

    return ranked;
  }
}
