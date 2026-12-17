import { Server as SocketIOServer } from 'socket.io';
import mongoose from 'mongoose';
import { Notification, INotification, NotificationType } from '../models/Notification.js';
import { User } from '../models/User.js';

let ioInstance: SocketIOServer | null = null;

export const setSocketIOInstance = (io: SocketIOServer): void => {
  ioInstance = io;
};

export const getSocketIOInstance = (): SocketIOServer | null => ioInstance;

export class NotificationService {
  /**
   * Create and dispatch real-time notification
   */
  static async createNotification(data: {
    recipientId: string;
    type: NotificationType;
    title: string;
    message: string;
    entityId?: string;
    entityType?: 'task' | 'leave' | 'timesheet' | 'project' | 'workload' | 'user' | 'announcement';
    metadata?: Record<string, any>;
  }): Promise<INotification> {
    const notification = await Notification.create({
      recipientId: new mongoose.Types.ObjectId(data.recipientId),
      type: data.type,
      title: data.title,
      message: data.message,
      entityId: data.entityId ? new mongoose.Types.ObjectId(data.entityId) : undefined,
      entityType: data.entityType,
      metadata: data.metadata,
      isRead: false,
    });

    // Push real-time event to recipient socket room if connected
    if (ioInstance) {
      ioInstance.to(`user:${data.recipientId}`).emit('notification:new', notification);
    }

    return notification;
  }

  /**
   * Broadcast alert to manager room or department room
   */
  static broadcastToRoom(room: string, event: string, payload: any): void {
    if (ioInstance) {
      ioInstance.to(room).emit(event, payload);
    }
  }

  /**
   * Fetch unread notifications for a user
   */
  static async getUserNotifications(
    userId: string,
    onlyUnread = false,
    limit = 30
  ): Promise<{ notifications: INotification[]; unreadCount: number }> {
    const query: any = {
      recipientId: new mongoose.Types.ObjectId(userId),
      title: { $not: /^Security Alert:/i },
    };
    if (onlyUnread) query.isRead = false;

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(query).sort({ createdAt: -1 }).limit(limit).lean(),
      Notification.countDocuments({
        recipientId: new mongoose.Types.ObjectId(userId),
        isRead: false,
        title: { $not: /^Security Alert:/i },
      }),
    ]);

    return { notifications: notifications as any, unreadCount };
  }

  /**
   * Broadcast an announcement:
   * - Admin / Manager: company-wide to all active staff in the organization
   * - Team Lead: team announcement to specified recipientIds (team members + leadership)
   */
  static async broadcastAnnouncement(opts: {
    organizationId: string;
    authorId: string;
    authorName: string;
    authorRole?: string;
    recipientIds?: string[];
    title: string;
    message: string;
    category?: string;
  }): Promise<{ deliveredCount: number; announcementId: string }> {
    const userFilter: any = {
      organizationId: new mongoose.Types.ObjectId(opts.organizationId),
      isActive: true,
    };
    if (Array.isArray(opts.recipientIds) && opts.recipientIds.length > 0) {
      userFilter._id = { $in: opts.recipientIds.map((id) => new mongoose.Types.ObjectId(id)) };
    }

    const activeUsers = await User.find(userFilter).select('_id').lean();

    const announcementId = new mongoose.Types.ObjectId().toString();
    const cleanTitle = opts.title.trim();
    const cleanMessage = opts.message.trim();
    const category = (opts.category || (opts.authorRole === 'lead' ? 'Team Update' : 'Company News')).trim();

    if (activeUsers.length === 0) {
      return { deliveredCount: 0, announcementId };
    }

    const docs = activeUsers.map((u) => ({
      recipientId: u._id,
      type: 'announcement' as const,
      title: cleanTitle,
      message: cleanMessage,
      entityId: new mongoose.Types.ObjectId(announcementId),
      entityType: 'announcement' as const,
      isRead: false,
      metadata: {
        announcementId,
        category,
        scope: Array.isArray(opts.recipientIds) && opts.recipientIds.length > 0 ? 'team' : 'company',
        authorId: opts.authorId,
        authorName: opts.authorName,
        postedByName: opts.authorName,
        postedByRole: opts.authorRole,
        organizationId: String(opts.organizationId),
      },
    }));

    const inserted = await Notification.insertMany(docs);
    if (ioInstance) {
      ioInstance.to(`org:${opts.organizationId}`).emit('notification:new', inserted[0]);
    }

    return { deliveredCount: inserted.length, announcementId };
  }

  /**
   * Fetch recent deduplicated company/team announcements visible to the current user
   */
  static async getCompanyAnnouncements(organizationId: string, userId?: string, limit = 10) {
    const matchStage: any = { type: 'announcement' };
    if (userId) {
      matchStage.$or = [
        { recipientId: new mongoose.Types.ObjectId(userId) },
        { 'metadata.organizationId': String(organizationId), 'metadata.scope': { $ne: 'team' } },
      ];
    } else {
      matchStage['metadata.organizationId'] = String(organizationId);
    }

    const rows = await Notification.aggregate([
      { $match: matchStage },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: { $ifNull: ['$metadata.announcementId', '$_id'] },
          title: { $first: '$title' },
          message: { $first: '$message' },
          category: { $first: '$metadata.category' },
          authorName: { $first: { $ifNull: ['$metadata.authorName', '$metadata.postedByName'] } },
          authorRole: { $first: '$metadata.postedByRole' },
          scope: { $first: '$metadata.scope' },
          createdAt: { $first: '$createdAt' },
        },
      },
      { $sort: { createdAt: -1 } },
      { $limit: limit },
    ]);
    return rows;
  }

  /**
   * Mark single notification as read
   */
  static async markAsRead(notificationId: string, userId: string): Promise<INotification | null> {
    const notif = await Notification.findOneAndUpdate(
      { _id: notificationId, recipientId: userId },
      { isRead: true, readAt: new Date() },
      { new: true }
    );
    return notif;
  }

  /**
   * Mark all user notifications as read
   */
  static async markAllAsRead(userId: string): Promise<number> {
    const res = await Notification.updateMany(
      { recipientId: userId, isRead: false },
      { isRead: true, readAt: new Date() }
    );
    return res.modifiedCount;
  }
}

