import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { AiAgentService } from '../services/ai.service.js';
import { AiConversation } from '../models/AiConversation.js';

export class AiController {
  static async chat(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const orgId = req.user?.organizationId;
      const { message, conversationId } = req.body;

      if (!message || typeof message !== 'string') {
        res.status(400).json({ success: false, message: 'Message string is required' });
        return;
      }

      const userName = [req.user?.firstName, req.user?.lastName].filter(Boolean).join(' ').trim();
      const result = await AiAgentService.processUserMessage({
        userId: userId!,
        organizationId: orgId!,
        message,
        conversationId,
        userRole: req.user?.role,
        userName: userName || undefined,
      });

      res.status(200).json({ success: true, data: result });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getConversations(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const conversations = await AiConversation.find({ userId })
        .select('title messages createdAt updatedAt')
        .sort({ updatedAt: -1 })
        .limit(20)
        .lean();

      const summary = conversations.map((c) => ({
        _id: c._id,
        title: c.title,
        messageCount: c.messages.length,
        lastMessage: c.messages[c.messages.length - 1]?.content.substring(0, 80) || '',
        updatedAt: c.updatedAt,
      }));

      res.status(200).json({ success: true, data: summary });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getConversationById(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const id = req.params.id;

      const conversation = await AiConversation.findOne({ _id: id, userId }).lean();
      if (!conversation) {
        res.status(404).json({ success: false, message: 'Conversation not found' });
        return;
      }

      res.status(200).json({ success: true, data: conversation });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async executeRebalance(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const { taskId, newAssigneeId, reason } = req.body;

      if (!taskId || !newAssigneeId) {
        res.status(400).json({ success: false, message: 'taskId and newAssigneeId are required' });
        return;
      }

      const updatedTask = await AiAgentService.executeRebalance({
        taskId,
        newAssigneeId,
        executedById: userId!,
        reason,
      });

      res.status(200).json({
        success: true,
        message: 'Autonomous workload rebalance executed successfully.',
        data: updatedTask,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async estimateTask(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { title, description } = req.body;

      const estimation = await AiAgentService.estimateTaskEffortAndSkills({
        title: title || 'Feature Task',
        description: description || '',
        organizationId: orgId,
      });

      res.status(200).json({ success: true, data: estimation });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createTaskFromEstimate(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const orgId = req.user?.organizationId;
      const { title, description, estimatedHours, priority, matchedSkills, stages, assigneeId } = req.body;

      if (!title || typeof title !== 'string') {
        res.status(400).json({ success: false, message: 'Task title is required' });
        return;
      }

      const task = await AiAgentService.createTaskFromEstimate({
        organizationId: orgId!,
        creatorId: userId!,
        title,
        description,
        estimatedHours,
        priority,
        requiredSkills: matchedSkills,
        stages,
        assigneeId,
      });

      res.status(201).json({
        success: true,
        message: `Task ${task.key} created from AI estimation.`,
        data: {
          _id: task._id,
          key: task.key,
          title: task.title,
          link: `/dashboard/tasks/${task._id}`,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}
