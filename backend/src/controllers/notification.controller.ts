import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { NotificationService } from '../services/notification.service.js';
import { User } from '../models/User.js';
import { getLeadTeamScope } from '../utils/leadScope.js';

export class NotificationController {
  static async getNotifications(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const { unreadOnly } = req.query;

      const result = await NotificationService.getUserNotifications(
        userId!,
        unreadOnly === 'true'
      );

      res.status(200).json({ success: true, count: result.notifications.length, unreadCount: result.unreadCount, data: result.notifications });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async markAsRead(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const id = req.params.id as string;
      const notif = await NotificationService.markAsRead(id, userId!);
      if (!notif) {
        res.status(404).json({ success: false, message: 'Notification not found' });
        return;
      }
      res.status(200).json({ success: true, data: notif });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async markAllAsRead(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const count = await NotificationService.markAllAsRead(userId!);
      res.status(200).json({ success: true, message: `Marked ${count} notifications as read` });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getAnnouncements(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const parsedLimit = Math.min(50, Math.max(1, parseInt(String(req.query?.limit || '15'), 10) || 15));
      const data = await NotificationService.getCompanyAnnouncements(orgId!, req.user?._id, parsedLimit);
      res.status(200).json({ success: true, count: data.length, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async postAnnouncement(req: AuthRequest, res: Response): Promise<void> {
    try {
      const title = String(req.body?.title || '').trim();
      const message = String(req.body?.message || '').trim();
      const defaultCategory = req.user?.role === 'lead' ? 'Team Update' : 'Company News';
      const category = String(req.body?.category || defaultCategory).trim();

      if (title.length < 3 || message.length < 5) {
        res.status(400).json({
          success: false,
          message: 'Please provide both a headline (3+ chars) and announcement message (5+ chars).',
        });
        return;
      }

      let recipientIds: string[] | undefined;
      if (req.user?.role === 'lead') {
        const [leadScope, leadership] = await Promise.all([
          getLeadTeamScope(req.user._id, req.user.organizationId, req.user.departmentId?.toString()),
          User.find({
            organizationId: req.user.organizationId,
            role: { $in: ['admin', 'manager'] },
            isActive: true,
          })
            .select('_id')
            .lean(),
        ]);
        recipientIds = Array.from(
          new Set([
            ...leadScope.memberUserIds,
            ...leadership.map((u) => u._id.toString()),
          ])
        );
      }

      const authorName = `${req.user?.firstName || 'Admin'} ${req.user?.lastName || ''}`.trim();
      const result = await NotificationService.broadcastAnnouncement({
        organizationId: req.user?.organizationId!,
        authorId: req.user?._id!,
        authorName,
        authorRole: req.user?.role,
        recipientIds,
        title,
        message,
        category,
      });

      res.status(201).json({
        success: true,
        message: `Announcement published to ${result.deliveredCount} team members.`,
        data: result,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}
