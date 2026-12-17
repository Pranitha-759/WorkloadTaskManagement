import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { DoubtSessionService } from '../services/doubt-session.service.js';
import { User } from '../models/User.js';

export class DoubtSessionController {
  static async getAvailableMentors(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { date, skillId, search, availableOnly } = req.query;

      const data = await DoubtSessionService.getAvailableMentors({
        organizationId: orgId!,
        requesterId: req.user?._id?.toString(),
        date: date as string | undefined,
        skillId: skillId as string | undefined,
        search: search as string | undefined,
        availableOnly: availableOnly === 'true',
      });

      res.status(200).json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getLeaderboard(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const leaderboard = await DoubtSessionService.getLeaderboard(orgId!);
      res.status(200).json({ success: true, count: leaderboard.length, data: leaderboard });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async listSessions(req: AuthRequest, res: Response): Promise<void> {
    try {
      const sessions = await DoubtSessionService.listSessions({
        organizationId: req.user?.organizationId!,
        userId: req.user?._id?.toString()!,
        userRole: req.user?.role || 'employee',
      });
      res.status(200).json({ success: true, count: sessions.length, data: sessions });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async bookSession(req: AuthRequest, res: Response): Promise<void> {
    try {
      const created = await DoubtSessionService.bookSession({
        organizationId: req.user?.organizationId!,
        requesterId: req.user?._id?.toString()!,
        ...req.body,
      });
      res.status(201).json({
        success: true,
        message: 'Doubt clearing session booked successfully.',
        data: created,
      });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async updateStatus(req: AuthRequest, res: Response): Promise<void> {
    try {
      const updated = await DoubtSessionService.updateSessionStatus({
        sessionId: String(req.params.id),
        actorId: req.user?._id?.toString()!,
        actorRole: req.user?.role || 'employee',
        status: req.body.status,
        mentorNotes: req.body.mentorNotes,
        meetingLink: req.body.meetingLink,
      });
      res.status(200).json({
        success: true,
        message: `Doubt session marked ${req.body.status}.`,
        data: updated,
      });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async submitNpsRating(req: AuthRequest, res: Response): Promise<void> {
    try {
      const result = await DoubtSessionService.submitNpsRating({
        sessionId: String(req.params.id),
        actorId: req.user?._id?.toString()!,
        actorRole: req.user?.role || 'employee',
        rating: typeof req.body.rating === 'number' ? Number(req.body.rating) : undefined,
        feedback: req.body.feedback ?? req.body.npsFeedback,
        npsScore: typeof req.body.npsScore === 'number' ? Number(req.body.npsScore) : undefined,
        npsFeedback: req.body.npsFeedback,
      });
      res.status(200).json({
        success: true,
        message: 'Thank you! Your rating has been recorded for mentor recognition.',
        data: result,
      });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async toggleMyAvailability(req: AuthRequest, res: Response): Promise<void> {
    try {
      if (req.user?.isVisitor || req.user?.role === 'visitor') {
        res.status(403).json({
          success: false,
          message: 'Availability status cannot be changed in visitor mode.',
        });
        return;
      }

      const updated = await User.findByIdAndUpdate(
        req.user?._id,
        { $set: { isAvailableForDoubts: Boolean(req.body.isAvailableForDoubts) } },
        { new: true }
      ).lean();

      res.status(200).json({
        success: true,
        data: { isAvailableForDoubts: updated?.isAvailableForDoubts !== false },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}
