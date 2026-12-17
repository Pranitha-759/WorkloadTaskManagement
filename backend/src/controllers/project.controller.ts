import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { enrichTaskWithStages } from '../utils/taskStages.js';

export class ProjectController {
  static async getProjects(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const { status, departmentId } = req.query;

      const query: any = { organizationId: orgId };
      if (status) query.status = status;
      if (departmentId) query.departmentId = departmentId;

      const projects = await Project.find(query)
        .populate('departmentId', 'name')
        .populate('teamId', 'name')
        .populate('managerId', 'firstName lastName email title avatar')
        .sort({ updatedAt: -1 })
        .lean();

      // Aggregate task metrics per project
      const enriched = await Promise.all(
        projects.map(async (p) => {
          const tasks = await Task.find({ project: p._id })
            .select('status dueDate stages estimatedHours actualHours')
            .lean();
          const totalTasks = tasks.length;
          const completedTasks = tasks.filter((t) => t.status === 'completed').length;
          const overdueTasks = tasks.filter(
            (t) => t.status !== 'completed' && new Date(t.dueDate) < new Date()
          ).length;

          const totalProgressSum = tasks.reduce((sum, t) => sum + (enrichTaskWithStages(t).progress || 0), 0);
          const progressPercent = totalTasks > 0 ? Math.round(totalProgressSum / totalTasks) : 0;

          return {
            ...p,
            totalTasks,
            completedTasks,
            overdueTasks,
            progressPercent,
          };
        })
      );

      res.status(200).json({ success: true, count: enriched.length, data: enriched });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createProject(req: AuthRequest, res: Response): Promise<void> {
    try {
      const orgId = req.user?.organizationId;
      const project = await Project.create({
        ...req.body,
        organizationId: orgId,
      });

      res.status(201).json({ success: true, data: project });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async updateProject(req: AuthRequest, res: Response): Promise<void> {
    try {
      const project = await Project.findByIdAndUpdate(req.params.id, req.body, { new: true });
      if (!project) {
        res.status(404).json({ success: false, message: 'Project not found' });
        return;
      }
      res.status(200).json({ success: true, data: project });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

