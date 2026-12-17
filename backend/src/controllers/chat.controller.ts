import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { TeamMessage } from '../models/TeamMessage.js';
import { User } from '../models/User.js';
import { Team } from '../models/Team.js';
import { TeamMembership } from '../models/TeamMembership.js';
import { Task } from '../models/Task.js';
import { NotificationService } from '../services/notification.service.js';
import { resolveBestManagerForEmployee } from '../utils/roleSpecialization.js';

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_BASE64_LENGTH = Math.ceil(MAX_ATTACHMENT_BYTES * 1.45);

export class ChatController {
  /**
   * GET /api/v1/chat/contacts
   * Returns prioritized contacts for Team Chat:
   * - Direct Team Lead(s) & Reporting Manager pinned first
   * - Direct teammates (same team/manager/department)
   * - Other colleagues in organization (for cross-team reference/help)
   */
  static async getContacts(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id);
      const orgId = String(req.user!.organizationId);

      const [me, allUsers, teams, memberships, unreadAgg, recentMessages] = await Promise.all([
        User.findById(userId).populate('departmentId', 'name').lean(),
        User.find({ organizationId: orgId, isActive: true, _id: { $ne: userId } })
          .select('firstName lastName email role title avatar departmentId managerId')
          .populate('departmentId', 'name')
          .lean(),
        Team.find({ organizationId: orgId, isActive: true }).select('_id name leadId departmentId').lean(),
        TeamMembership.find({ isActive: true }).select('userId teamId roleInTeam').lean(),
        TeamMessage.aggregate([
          {
            $match: {
              organizationId: new mongoose.Types.ObjectId(orgId),
              recipientId: new mongoose.Types.ObjectId(userId),
              isRead: false,
            },
          },
          { $group: { _id: '$senderId', count: { $sum: 1 } } },
        ]),
        TeamMessage.find({
          organizationId: orgId,
          $or: [{ senderId: userId }, { recipientId: userId }],
        })
          .sort({ createdAt: -1 })
          .limit(300)
          .select('senderId recipientId text attachments taskRef createdAt')
          .lean(),
      ]);

      const unreadByPeer = new Map<string, number>();
      unreadAgg.forEach((row: any) => unreadByPeer.set(row._id.toString(), row.count));

      const lastMsgByPeer = new Map<string, any>();
      for (const msg of recentMessages as any[]) {
        const sId = msg.senderId.toString();
        const rId = msg.recipientId.toString();
        const peerId = sId === userId ? rId : sId;
        if (!lastMsgByPeer.has(peerId)) {
          lastMsgByPeer.set(peerId, {
            text: msg.text || (msg.attachments?.length ? `📎 Shared ${msg.attachments[0].name}` : ''),
            createdAt: msg.createdAt,
            fromMe: sId === userId,
          });
        }
      }

      // Identify user's team IDs & direct manager / team lead IDs
      const myTeamIds = new Set(
        memberships.filter((m: any) => m.userId.toString() === userId).map((m: any) => m.teamId.toString())
      );

      const myLeadIds = new Set<string>();
      teams.forEach((t: any) => {
        if (myTeamIds.has(t._id.toString()) && t.leadId) {
          myLeadIds.add(t.leadId.toString());
        }
      });

      const managers = allUsers.filter((u: any) => u.role === 'manager');
      const resolvedManager = me
        ? me.managerId
          ? allUsers.find((u: any) => u._id.toString() === me.managerId?.toString())
          : resolveBestManagerForEmployee(me, managers)
        : null;
      const myManagerId = resolvedManager?._id?.toString() || me?.managerId?.toString() || '';

      // Fallback Team Lead matching under same manager or department
      if (myLeadIds.size === 0 && me) {
        const myDeptId = (me.departmentId as any)?._id?.toString() || me.departmentId?.toString() || '';
        allUsers
          .filter(
            (u: any) =>
              u.role === 'lead' &&
              ((myManagerId && u.managerId?.toString() === myManagerId) ||
                (myDeptId && ((u.departmentId as any)?._id?.toString() || u.departmentId?.toString()) === myDeptId))
          )
          .forEach((l: any) => myLeadIds.add(l._id.toString()));
      }

      const teammateIds = new Set<string>();
      memberships.forEach((m: any) => {
        if (myTeamIds.has(m.teamId.toString()) && m.userId.toString() !== userId) {
          teammateIds.add(m.userId.toString());
        }
      });

      const myDeptId = (me?.departmentId as any)?._id?.toString() || me?.departmentId?.toString() || '';

      const contacts = allUsers.map((u: any) => {
        const id = u._id.toString();
        const uDeptId = u.departmentId?._id?.toString() || u.departmentId?.toString() || '';
        const isMyLead = myLeadIds.has(id);
        const isMyManager = Boolean(myManagerId && id === myManagerId);
        const isDirectReport = Boolean(u.managerId && u.managerId.toString() === userId);
        const sameMgr = Boolean(myManagerId && u.managerId?.toString() === myManagerId);
        const sameDept = Boolean(myDeptId && uDeptId === myDeptId);
        const isTeammate = teammateIds.has(id) || sameMgr || sameDept || isDirectReport;

        let relationGroup: 'leadership' | 'teammate' | 'organization' = 'organization';
        let relationBadge = u.departmentId?.name || 'Organization';

        if (isMyLead) {
          relationGroup = 'leadership';
          relationBadge = 'Your Team Lead';
        } else if (isMyManager) {
          relationGroup = 'leadership';
          relationBadge = 'Your Manager';
        } else if (isDirectReport) {
          relationGroup = 'teammate';
          relationBadge = 'Your Team Member';
        } else if (isTeammate) {
          relationGroup = 'teammate';
          relationBadge = 'Your Team';
        }

        const lastMessage = lastMsgByPeer.get(id) || null;
        return {
          id,
          fullName: `${u.firstName} ${u.lastName}`.trim(),
          email: u.email,
          role: u.role,
          title: u.title,
          avatarUrl: u.avatar,
          department: u.departmentId?.name || 'General',
          relationGroup,
          relationBadge,
          unreadCount: unreadByPeer.get(id) || 0,
          lastMessage,
        };
      });

      const groupRank = { leadership: 0, teammate: 1, organization: 2 };
      contacts.sort((a, b) => {
        if (a.unreadCount !== b.unreadCount && (a.unreadCount > 0 || b.unreadCount > 0)) {
          return b.unreadCount - a.unreadCount;
        }
        const aTime = a.lastMessage?.createdAt ? new Date(a.lastMessage.createdAt).getTime() : 0;
        const bTime = b.lastMessage?.createdAt ? new Date(b.lastMessage.createdAt).getTime() : 0;
        if (aTime !== bTime && (aTime > 0 || bTime > 0)) {
          return bTime - aTime;
        }
        const rankDiff = groupRank[a.relationGroup] - groupRank[b.relationGroup];
        if (rankDiff !== 0) return rankDiff;
        return a.fullName.localeCompare(b.fullName);
      });

      res.json({
        success: true,
        data: {
          contacts,
          totalUnread: Array.from(unreadByPeer.values()).reduce((sum, n) => sum + n, 0),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/chat/unread
   */
  static async getUnreadCount(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const unreadCount = await TeamMessage.countDocuments({
        organizationId: req.user!.organizationId,
        recipientId: req.user!._id,
        isRead: false,
      });
      res.json({ success: true, data: { unreadCount } });
    } catch (error) {
      next(error);
    }
  }

  /**
   * GET /api/v1/chat/messages/:peerId
   */
  static async getConversation(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = String(req.user!._id);
      const orgId = String(req.user!.organizationId);
      const peerId = String(req.params.peerId || '');

      if (!mongoose.Types.ObjectId.isValid(peerId)) {
        res.status(400).json({ success: false, message: 'Invalid recipient ID' });
        return;
      }

      const peer = await User.findOne({ _id: peerId, organizationId: orgId })
        .select('firstName lastName email role title avatar departmentId')
        .populate('departmentId', 'name')
        .lean();

      if (!peer) {
        res.status(404).json({ success: false, message: 'Team member not found' });
        return;
      }

      await TeamMessage.updateMany(
        {
          organizationId: orgId,
          senderId: peerId,
          recipientId: userId,
          isRead: false,
        },
        { $set: { isRead: true, readAt: new Date() } }
      );

      const messages = await TeamMessage.find({
        organizationId: orgId,
        $or: [
          { senderId: userId, recipientId: peerId },
          { senderId: peerId, recipientId: userId },
        ],
      })
        .sort({ createdAt: 1 })
        .limit(150)
        .lean();

      res.json({
        success: true,
        data: {
          peer: {
            id: peer._id.toString(),
            fullName: `${peer.firstName} ${peer.lastName}`.trim(),
            email: peer.email,
            role: peer.role,
            title: peer.title,
            avatarUrl: peer.avatar,
            department: (peer.departmentId as any)?.name || 'General',
          },
          messages: messages.map((m: any) => ({
            id: m._id.toString(),
            senderId: m.senderId.toString(),
            recipientId: m.recipientId.toString(),
            text: m.text,
            taskRef: m.taskRef || null,
            attachments: m.attachments || [],
            isRead: m.isRead,
            createdAt: m.createdAt,
          })),
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * POST /api/v1/chat/messages
   * Send message + optional PDF / Excel / Image attachments (up to 10 MB each) + optional task reference
   */
  static async sendMessage(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const senderId = String(req.user!._id);
      const orgId = String(req.user!.organizationId);
      const { recipientId, text = '', attachments = [], taskKey } = req.body;

      if (!recipientId || !mongoose.Types.ObjectId.isValid(recipientId)) {
        res.status(400).json({ success: false, message: 'Valid recipientId is required' });
        return;
      }

      if (recipientId === senderId) {
        res.status(400).json({ success: false, message: 'Cannot send direct message to yourself' });
        return;
      }

      const recipient = await User.findOne({ _id: recipientId, organizationId: orgId, isActive: true }).lean();
      if (!recipient) {
        res.status(404).json({ success: false, message: 'Recipient not found in your organization' });
        return;
      }

      const cleanText = String(text || '').trim();
      const validAttachments = Array.isArray(attachments) ? attachments.slice(0, 5) : [];
      if (!cleanText && validAttachments.length === 0) {
        res.status(400).json({ success: false, message: 'Message text or at least one file attachment is required' });
        return;
      }

      for (const att of validAttachments) {
        if (!att?.name || !att?.url || !['pdf', 'excel', 'image'].includes(att.fileType)) {
          res.status(400).json({ success: false, message: 'Each attachment must be a valid PDF, Excel, or image file' });
          return;
        }
        if (typeof att.size === 'number' && att.size > MAX_ATTACHMENT_BYTES) {
          res.status(400).json({ success: false, message: `File "${att.name}" exceeds the 10 MB limit` });
          return;
        }
        if (typeof att.url === 'string' && att.url.length > MAX_BASE64_LENGTH) {
          res.status(400).json({ success: false, message: `File "${att.name}" exceeds the 10 MB limit` });
          return;
        }
      }

      let taskRef: { taskId?: mongoose.Types.ObjectId; key?: string; title?: string } | undefined;
      if (taskKey && String(taskKey).trim()) {
        const cleanKey = String(taskKey).trim().toUpperCase();
        const task = await Task.findOne({ organizationId: orgId, key: cleanKey }).select('_id key title').lean();
        if (task) {
          taskRef = { taskId: task._id, key: task.key, title: task.title };
        } else {
          taskRef = { key: cleanKey };
        }
      }

      const msg = await TeamMessage.create({
        organizationId: orgId,
        senderId,
        recipientId,
        text: cleanText,
        taskRef,
        attachments: validAttachments,
        isRead: false,
      });

      const payload = {
        id: msg._id.toString(),
        senderId,
        recipientId: String(recipientId),
        text: msg.text,
        taskRef: msg.taskRef || null,
        attachments: msg.attachments,
        isRead: false,
        createdAt: msg.createdAt,
      };

      NotificationService.broadcastToRoom(`user:${recipientId}`, 'chat:message', payload);
      NotificationService.broadcastToRoom(`user:${senderId}`, 'chat:message', payload);

      res.status(201).json({
        success: true,
        data: payload,
      });
    } catch (error) {
      next(error);
    }
  }
}
