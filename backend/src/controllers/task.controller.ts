import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { Task, ITask } from '../models/Task.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { TeamMessage } from '../models/TeamMessage.js';
import { Timesheet } from '../models/Timesheet.js';
import { Notification } from '../models/Notification.js';
import { DoubtSession } from '../models/DoubtSession.js';
import { NotificationService } from '../services/notification.service.js';
import { EmailService, resolvePublicAppUrl } from '../services/email.service.js';
import { TaskAssignmentHistory } from '../models/TaskAssignmentHistory.js';
import { memoryCache } from '../utils/cache.js';
import { getLeadTeamScope, resolveRoleTaskScope } from '../utils/leadScope.js';
import {
  buildDefaultStagesForStatus,
  computeStageSummary,
  enrichTaskWithStages,
} from '../utils/taskStages.js';
import {
  ensureTaskLeadAndManagerInvolvement,
  isManagerApprovalStage,
} from '../utils/taskGovernance.js';

export class TaskController {
  private static populateTaskQuery(query: any) {
    return query
      .populate('assignee', 'firstName lastName email avatar title role')
      .populate('creator', 'firstName lastName email avatar role')
      .populate('project', 'title key')
      .populate('department', 'name')
      .populate('team', 'name')
      .populate('requiredSkills.skillId', 'name category')
      .populate('stages.assignee', 'firstName lastName email avatar title role')
      .populate('stages.submittedBy', 'firstName lastName email role title')
      .populate('stages.completedBy', 'firstName lastName role')
      .populate('stages.comments.userId', 'firstName lastName email avatar title role')
      .populate('attachments.uploadedBy', 'firstName lastName email role');
  }

  /**
   * Notify Team Lead(s) and Manager(s) in BOTH portal & email when Employee or Team Lead submits work for approval.
   */
  private static async dispatchStageSubmissionAlerts(opts: {
    task: any;
    stage: any;
    actorId: string;
    actorName: string;
    actorRole: string;
    explicitRecipientId?: string;
    note?: string;
    attachmentName?: string;
    requestOrigin?: string;
  }) {
    const { task, stage, actorId, actorName, actorRole, explicitRecipientId, note, attachmentName, requestOrigin } = opts;
    const orderedStages = [...(task.stages || [])].sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
    const leadStage = orderedStages[0];
    const finalSignoffStage = orderedStages[orderedStages.length - 1];

    const recipientIds = new Set<string>();
    if (explicitRecipientId && mongoose.Types.ObjectId.isValid(explicitRecipientId) && explicitRecipientId !== actorId) {
      recipientIds.add(explicitRecipientId);
    }
    if (task.creator && task.creator.toString() !== actorId) {
      recipientIds.add(task.creator.toString());
    }
    if (actorRole !== 'lead' && leadStage?.assignee && leadStage.assignee.toString() !== actorId) {
      recipientIds.add(leadStage.assignee.toString());
    }
    if (finalSignoffStage?.assignee && finalSignoffStage.assignee.toString() !== actorId) {
      recipientIds.add(finalSignoffStage.assignee.toString());
    }
    const targetUserIdsToCheck = [task.assignee?.toString(), actorId].filter(
      (uid): uid is string => Boolean(uid) && mongoose.Types.ObjectId.isValid(uid)
    );
    if (targetUserIdsToCheck.length > 0) {
      const relatedUsers = await User.find({ _id: { $in: targetUserIdsToCheck } })
        .select('managerId departmentId')
        .lean();
      for (const ru of relatedUsers) {
        if (ru.managerId && ru.managerId.toString() !== actorId) {
          recipientIds.add(ru.managerId.toString());
        }
      }
      if (actorRole !== 'lead') {
        const deptIds = relatedUsers.map((u) => u.departmentId).filter(Boolean);
        if (deptIds.length > 0) {
          const deptLeads = await User.find({
            organizationId: task.organizationId,
            departmentId: { $in: deptIds },
            role: 'lead',
            isActive: true,
          })
            .select('_id')
            .lean();
          deptLeads.forEach((dl) => {
            if (dl._id.toString() !== actorId) recipientIds.add(dl._id.toString());
          });
        }
      }
    }

    if (recipientIds.size === 0) return;

    const actionTitle =
      actorRole === 'lead'
        ? `Action Needed — Manager Approval: ${task.key}`
        : `Action Needed — Accept Work: ${task.key}`;
    const cleanNote = note && String(note).trim() ? String(note).trim() : '';
    const actionMsg = `${actorName} (${actorRole === 'lead' ? 'Team Lead' : 'Employee'}) submitted Stage ${stage.order} "${stage.title}"${
      attachmentName ? ` with "${attachmentName}"` : ''
    } on "${task.title}". Accept & mark Done to unlock the next stage.${cleanNote ? ` Note: ${cleanNote.slice(0, 90)}` : ''}`;

    const baseAppUrl = resolvePublicAppUrl(requestOrigin);
    const taskUrl = `${baseAppUrl}/dashboard/tasks/${task._id}`;

    const validRecipientIds = Array.from(recipientIds).filter((uid) =>
      mongoose.Types.ObjectId.isValid(uid)
    );
    if (validRecipientIds.length === 0) return;
    const recipientDocs = await User.find({ _id: { $in: validRecipientIds }, isActive: true })
      .select('firstName lastName email')
      .lean();

    await Promise.all(
      recipientDocs.map((rec) => {
        const recId = rec._id.toString();
        if (rec.email) {
          EmailService.sendStageApprovalActionEmail({
            to: rec.email,
            recipientName: `${rec.firstName} ${rec.lastName}`.trim(),
            submitterName: actorName,
            submitterRole: actorRole,
            taskKey: task.key,
            taskTitle: task.title,
            stageOrder: stage.order || 1,
            stageTitle: stage.title,
            submissionNote: cleanNote || undefined,
            attachmentName,
            taskUrl,
          }).catch(() => null);
        }
        return NotificationService.createNotification({
          recipientId: recId,
          type: 'task_assigned',
          title: actionTitle,
          message: actionMsg,
          entityId: task._id.toString(),
          entityType: 'task',
        }).catch(() => null);
      })
    );
  }

  private static syncTaskProgressState(task: any) {
    const summary = computeStageSummary(task.stages as any, task.status);
    const orderedStages = [...(task.stages || [])].sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
    const allNonApprovalDone =
      orderedStages.length >= 2 &&
      orderedStages.slice(0, orderedStages.length - 1).every((s: any) => s.status === 'completed') &&
      orderedStages[orderedStages.length - 1]?.status !== 'completed';
    const hasSubmittedStage = orderedStages.some((s: any) => s.status === 'submitted');

    const estHours = Number(task.estimatedHours || 0);
    const ratio = summary.totalStages > 0 ? summary.completedStages / summary.totalStages : 0;

    if (summary.completedStages === summary.totalStages && summary.totalStages > 0) {
      task.status = 'completed';
      task.completedAt = task.completedAt || new Date();
      task.remainingHours = 0;
    } else if (allNonApprovalDone || hasSubmittedStage) {
      task.status = 'under_review';
      task.completedAt = undefined;
      if (estHours > 0) {
        task.remainingHours = Math.max(0, Math.round((1 - ratio) * estHours * 10) / 10);
      }
    } else if (summary.completedStages > 0) {
      if (['completed', 'under_review', 'todo', 'backlog'].includes(task.status)) {
        task.status = 'in_progress';
      }
      task.completedAt = undefined;
      if (estHours > 0) {
        task.remainingHours = Math.max(0, Math.round((1 - ratio) * estHours * 10) / 10);
      }
    } else {
      if (['completed', 'under_review'].includes(task.status)) {
        task.status = 'todo';
      }
      task.completedAt = undefined;
      if (estHours > 0) {
        task.remainingHours = estHours;
      }
    }

    return { summary, orderedStages, allNonApprovalDone, hasSubmittedStage };
  }

  private static async syncProjectCompletion(projectId: any) {
    if (!projectId) return;
    try {
      const projTasks = await Task.find({ project: projectId }).select('status stages estimatedHours actualHours').lean();
      if (projTasks.length === 0) return;
      const allDone = projTasks.every((t) => {
        const s = computeStageSummary(t.stages as any, t.status);
        return t.status === 'completed' || (s.totalStages > 0 && s.completedStages === s.totalStages);
      });
      const proj = await Project.findById(projectId).select('status actualEndDate');
      if (!proj) return;
      if (allDone && proj.status !== 'completed') {
        proj.status = 'completed';
        proj.actualEndDate = new Date();
        await proj.save();
      } else if (!allDone && proj.status === 'completed') {
        proj.status = 'active';
        proj.actualEndDate = undefined;
        await proj.save();
      }
    } catch {
      // Non-blocking project sync
    }
  }

  private static canUserAccessTask(task: any, user?: AuthRequest['user']): boolean {
    if (!user || user.role !== 'employee' || !user._id) return true;
    const empIdStr = String(user._id);
    const isPrimary =
      (task.assignee as any)?._id?.toString() === empIdStr || task.assignee?.toString() === empIdStr;
    const isStageOwner = Array.isArray(task.stages)
      ? task.stages.some(
          (s: any) =>
            (s.assignee as any)?._id?.toString() === empIdStr || s.assignee?.toString() === empIdStr
        )
      : false;
    return isPrimary || isStageOwner;
  }

  /**
   * Apply multi-tier sequential stage workflow & acceptance rules:
   * - Earlier stages must be `completed` before moving to the next stage.
   * - Employee submissions move stage to `submitted` (awaiting Team Lead / Manager acceptance).
   * - Team Lead accepting an Employee submission marks it `completed` (auto-tick Done ✓).
   * - Team Lead submitting their own work moves stage to `submitted` (awaiting Manager approval).
   * - Manager / Admin approving any stage marks it `completed` (auto-tick Done ✓).
   */
  private static applyStageWorkflowTransition(opts: {
    stage: any;
    allStages: any[];
    taskAssigneeId?: string;
    actorId: string;
    actorRole: string;
    isVisitor?: boolean;
    requestedStatus?: 'pending' | 'submitted' | 'completed';
    note?: string;
  }): {
    ok: boolean;
    httpStatus?: number;
    error?: string;
    outcome?: 'returned' | 'reopened' | 'submitted_for_lead' | 'submitted_for_manager' | 'completed';
    noteLabel?: string;
    priorSubmitterId?: string;
  } {
    const { stage, allStages, taskAssigneeId, actorId, actorRole, isVisitor, requestedStatus, note } = opts;
    const ordered = [...(allStages || [])].sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
    const canFinalizeApproval = ['admin', 'manager'].includes(actorRole);
    const prevStatus = stage.status || 'pending';
    const priorSubmitterId = stage.submittedBy ? stage.submittedBy.toString() : undefined;

    if (requestedStatus === 'pending') {
      if (['employee', 'visitor'].includes(actorRole) && prevStatus !== 'pending') {
        return {
          ok: false,
          httpStatus: 403,
          error: 'Only a Team Lead, Manager, or Admin can return or reopen stages.',
        };
      }
      stage.status = 'pending';
      stage.submittedAt = undefined;
      stage.submittedBy = undefined;
      stage.submittedRole = undefined;
      stage.submissionNote = note && String(note).trim() ? String(note).trim() : undefined;
      stage.completedAt = undefined;
      stage.completedBy = undefined;
      return {
        ok: true,
        outcome: prevStatus === 'submitted' ? 'returned' : 'reopened',
        noteLabel:
          prevStatus === 'submitted'
            ? `returned stage "${stage.title}" for revision`
            : `reopened stage "${stage.title}" to Pending`,
        priorSubmitterId,
      };
    }

    // Check sequential order: every previous stage must be completed before moving forward
    const stageIdx = ordered.findIndex(
      (s: any) =>
        (stage._id && s._id && s._id.toString() === stage._id.toString()) ||
        s.order === stage.order
    );
    if (stageIdx > 0) {
      const blockingPrev = ordered.slice(0, stageIdx).find((s: any) => s.status !== 'completed');
      if (blockingPrev) {
        const reason =
          blockingPrev.status === 'submitted'
            ? 'awaiting acceptance/approval'
            : 'not completed yet';
        return {
          ok: false,
          httpStatus: 400,
          error: `Stage ${blockingPrev.order} ("${blockingPrev.title}") is ${reason}. It must be accepted and marked Done before moving to "${stage.title}".`,
        };
      }
    }

    if (isManagerApprovalStage(stage, ordered) && !canFinalizeApproval) {
      return {
        ok: false,
        httpStatus: 403,
        error: 'Only a Manager or Admin can approve and complete the Final Review & Sign-off stage.',
      };
    }

    const cleanNote = note && String(note).trim() ? String(note).trim() : undefined;

    // Role 1: Employee / Visitor submits work -> waits for Team Lead or Manager acceptance
    if (actorRole === 'employee' || actorRole === 'visitor') {
      if (actorRole === 'employee') {
        const stageOwnerId = stage.assignee
          ? String((stage.assignee as any)._id || stage.assignee)
          : taskAssigneeId;
        if (stageOwnerId && stageOwnerId !== actorId) {
          return {
            ok: false,
            httpStatus: 403,
            error: `Only the allocated stage owner can upload and submit work for "${stage.title}".`,
          };
        }
      }
      if (prevStatus === 'submitted') {
        return {
          ok: false,
          httpStatus: 403,
          error: `Stage "${stage.title}" is submitted and waiting for Team Lead / Manager acceptance.`,
        };
      }
      if (prevStatus === 'completed') {
        return {
          ok: false,
          httpStatus: 403,
          error: `Stage "${stage.title}" is already accepted and marked Done.`,
        };
      }
      stage.status = 'submitted';
      stage.submittedAt = new Date();
      stage.submittedRole = 'employee';
      if (actorId && mongoose.Types.ObjectId.isValid(actorId)) {
        stage.submittedBy = new mongoose.Types.ObjectId(actorId);
      } else {
        stage.submittedBy = undefined;
      }
      if (cleanNote) stage.submissionNote = cleanNote;
      stage.completedAt = undefined;
      stage.completedBy = undefined;
      return {
        ok: true,
        outcome: 'submitted_for_lead',
        noteLabel: `submitted stage "${stage.title}" for Team Lead / Manager acceptance`,
      };
    }

    // Role 2: Team Lead
    if (actorRole === 'lead') {
      if (prevStatus === 'submitted' && stage.submittedRole === 'employee') {
        // Team Lead accepts employee submission -> auto-tick Done ✓
        stage.status = 'completed';
        stage.completedAt = new Date();
        if (!isVisitor && actorId) {
          stage.completedBy = new mongoose.Types.ObjectId(actorId);
        }
        return {
          ok: true,
          outcome: 'completed',
          noteLabel: `accepted employee work & marked stage "${stage.title}" Done ✓`,
          priorSubmitterId,
        };
      }

      if (prevStatus === 'submitted' && stage.submittedRole === 'lead') {
        return {
          ok: false,
          httpStatus: 403,
          error: `Team Lead submission on "${stage.title}" requires Manager approval before moving to the next stage.`,
        };
      }

      // Team Lead completing their own stage work -> requires Manager approval
      stage.status = 'submitted';
      stage.submittedAt = new Date();
      stage.submittedRole = 'lead';
      if (!isVisitor && actorId) {
        stage.submittedBy = new mongoose.Types.ObjectId(actorId);
      }
      if (cleanNote) stage.submissionNote = cleanNote;
      stage.completedAt = undefined;
      stage.completedBy = undefined;
      return {
        ok: true,
        outcome: 'submitted_for_manager',
        noteLabel: `submitted Team Lead work on "${stage.title}" for Manager approval`,
      };
    }

    // Role 3: Manager / Admin / Visitor approves/completes -> auto-tick Done ✓
    stage.status = 'completed';
    stage.completedAt = new Date();
    if (!isVisitor && actorId) {
      stage.completedBy = new mongoose.Types.ObjectId(actorId);
    }
    return {
      ok: true,
      outcome: 'completed',
      noteLabel:
        prevStatus === 'submitted'
          ? `approved submission & marked stage "${stage.title}" Done ✓`
          : `marked stage "${stage.title}" Done ✓`,
      priorSubmitterId,
    };
  }

  private static resolveAttachmentType(
    name: string,
    mimeType?: string,
    url?: string,
    explicitType?: string
  ): 'pdf' | 'excel' | 'image' | 'other' {
    if (explicitType === 'pdf' || explicitType === 'excel' || explicitType === 'image') {
      return explicitType;
    }
    const lowerName = (name || '').toLowerCase();
    const lowerMime = (mimeType || '').toLowerCase();
    const lowerUrl = (url || '').slice(0, 80).toLowerCase();

    if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf') || lowerUrl.startsWith('data:application/pdf')) {
      return 'pdf';
    }
    if (
      lowerMime.includes('spreadsheet') ||
      lowerMime.includes('excel') ||
      lowerMime.includes('csv') ||
      lowerName.endsWith('.xlsx') ||
      lowerName.endsWith('.xls') ||
      lowerName.endsWith('.csv')
    ) {
      return 'excel';
    }
    if (lowerMime.startsWith('image/') || lowerUrl.startsWith('data:image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lowerName)) {
      return 'image';
    }
    return 'other';
  }

  private static normalizeAttachments(rawList: any[], uploaderId?: string) {
    if (!Array.isArray(rawList)) return [];
    return rawList
      .filter((a) => a && a.name && a.url)
      .map((a) => ({
        name: String(a.name).trim(),
        url: String(a.url),
        mimeType: a.mimeType ? String(a.mimeType) : undefined,
        fileType: TaskController.resolveAttachmentType(a.name, a.mimeType, a.url, a.fileType),
        size: Number(a.size || 0),
        ...(uploaderId && mongoose.Types.ObjectId.isValid(uploaderId)
          ? { uploadedBy: new mongoose.Types.ObjectId(uploaderId) }
          : {}),
        uploadedAt: new Date(),
      }));
  }

  static async getTasks(req: AuthRequest, res: Response): Promise<void> {
    try {
      const {
        assignee,
        department,
        team,
        project,
        status,
        priority,
        search,
        startDate,
        dueDate,
      } = req.query;

      const andClauses: any[] = [];
      const requestedScope = String(req.query.scope || '').toLowerCase();
      const allowAllScope =
        ['manager', 'lead'].includes(req.user?.role || '') && requestedScope === 'all';
      const allowMineScope =
        ['manager', 'lead'].includes(req.user?.role || '') && requestedScope === 'mine';
      if (allowAllScope) {
        if (req.user?.organizationId) {
          const orgProjectIds = await Project.find({ organizationId: req.user.organizationId }).distinct('_id');
          andClauses.push({ project: { $in: orgProjectIds } });
        }
      } else if (allowMineScope && req.user?._id) {
        const roleScope = await resolveRoleTaskScope(req.user);
        if (roleScope.taskFilter) {
          andClauses.push(roleScope.taskFilter);
        }
        const myObjId = new mongoose.Types.ObjectId(req.user._id);
        andClauses.push({ $or: [{ assignee: myObjId }, { 'stages.assignee': myObjId }] });
      } else {
        const roleScope = await resolveRoleTaskScope(req.user);
        if (roleScope.taskFilter) {
          andClauses.push(roleScope.taskFilter);
        }
      }
      if (assignee) {
        andClauses.push({ $or: [{ assignee }, { 'stages.assignee': assignee }] });
      }
      if (department) andClauses.push({ department });
      if (team) andClauses.push({ team });
      if (project) andClauses.push({ project });
      if (status) {
        if (typeof status === 'string' && status.includes(',')) {
          andClauses.push({ status: { $in: status.split(',') } });
        } else {
          andClauses.push({ status });
        }
      }
      if (priority) andClauses.push({ priority });
      if (search) {
        andClauses.push({
          $or: [
            { title: { $regex: search, $options: 'i' } },
            { key: { $regex: search, $options: 'i' } },
            { description: { $regex: search, $options: 'i' } },
          ],
        });
      }
      if (startDate) andClauses.push({ startDate: { $gte: new Date(startDate as string) } });
      if (dueDate) andClauses.push({ dueDate: { $lte: new Date(dueDate as string) } });

      const query = andClauses.length > 0 ? { $and: andClauses } : {};

      const includeAttachmentUrls = req.query.includeAttachmentUrls === '1';
      const scopeId = ['employee', 'lead', 'manager'].includes(req.user?.role || '')
        ? String(req.user?._id || '')
        : '';
      const cacheKey = `tasks_list:${req.user?.organizationId || ''}:${req.user?.role || ''}:${scopeId}:${req.originalUrl}`;
      const cached = memoryCache.get(cacheKey);
      if (cached) {
        res.status(200).json(cached);
        return;
      }

      const baseFind = includeAttachmentUrls
        ? Task.find(query)
        : Task.find(query).select('-attachments.url -stages.submittedAttachment.url -stages.comments.imageUrl -activityHistory');

      const tasks = await TaskController.populateTaskQuery(baseFind)
        .sort({ dueDate: 1 })
        .lean();

      const tasksWithProgress = tasks.map((t: any) => enrichTaskWithStages(t));

      const responseData = { success: true, count: tasksWithProgress.length, data: tasksWithProgress };
      memoryCache.set(cacheKey, responseData, 45);
      res.status(200).json(responseData);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getTaskById(req: AuthRequest, res: Response): Promise<void> {
    try {
      const task = await TaskController.populateTaskQuery(Task.findById(req.params.id))
        .populate('comments.userId', 'firstName lastName email avatar')
        .populate('activityHistory.performedBy', 'firstName lastName')
        .lean();

      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      // Fetch assignment history
      const history = await TaskAssignmentHistory.find({ taskId: task._id })
        .populate('previousAssigneeId', 'firstName lastName email avatar')
        .populate('newAssigneeId', 'firstName lastName email avatar')
        .populate('assignedById', 'firstName lastName email')
        .sort({ assignedAt: -1 })
        .lean();

      res.status(200).json({
        success: true,
        data: { ...enrichTaskWithStages(task), assignmentHistory: history },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createTask(req: AuthRequest, res: Response): Promise<void> {
    try {
      const creatorId = req.user?._id;

      // Auto generate task key like WS-101
      const count = await Task.countDocuments();
      const key = `WS-${100 + count + 1}`;

      const stages =
        Array.isArray(req.body.stages) && req.body.stages.length > 0
          ? req.body.stages.map((s: any, idx: number) => ({
              title: String(s.title).trim(),
              order: s.order || idx + 1,
              status: s.status === 'completed' ? 'completed' : 'pending',
              stakeholderRole: s.stakeholderRole?.trim() || 'Contributor',
              ...(s.assignee ? { assignee: new mongoose.Types.ObjectId(s.assignee) } : {}),
              ...(s.status === 'completed' ? { completedAt: new Date(), completedBy: creatorId } : {}),
            }))
          : buildDefaultStagesForStatus(req.body.status || 'todo');

      const attachments = TaskController.normalizeAttachments(req.body.attachments, creatorId);

      let scopedTeamId = req.body.team;
      let scopedDepartmentId = req.body.department;

      if (req.user?.role === 'lead' && creatorId) {
        const leadScope = await getLeadTeamScope(
          creatorId,
          req.user.organizationId,
          req.user.departmentId?.toString()
        );
        if (!scopedTeamId && leadScope.teamIds.length > 0) {
          scopedTeamId = leadScope.teamIds[0];
        }
        if (!scopedDepartmentId && req.user.departmentId) {
          scopedDepartmentId = req.user.departmentId;
        }
      }

      const governance = await ensureTaskLeadAndManagerInvolvement({
        organizationId: req.user?.organizationId,
        taskTitle: req.body.title,
        projectId: req.body.project,
        departmentId: scopedDepartmentId || req.body.department,
        teamId: scopedTeamId || req.body.team,
        assigneeId: req.body.assignee,
        actorId: creatorId,
        actorRole: req.user?.role,
        stages,
      });
      const stageAutoNote = governance.notes.length > 0 ? `, ${governance.notes.join('; ')}` : '';

      const task = await Task.create({
        ...req.body,
        ...(scopedTeamId ? { team: scopedTeamId } : {}),
        ...(scopedDepartmentId ? { department: scopedDepartmentId } : {}),
        attachments,
        stages,
        key,
        creator: creatorId,
        remainingHours: req.body.estimatedHours || 8.5,
        activityHistory: [
          {
            action: 'created',
            performedBy: creatorId,
            timestamp: new Date(),
            details: `Task created with priority ${req.body.priority || 'medium'} (${stages.length} stages${
              attachments.length > 0 ? `, ${attachments.length} clearance file(s)` : ''
            }${stageAutoNote})`,
          },
        ],
      });

      memoryCache.flush();

      // Notify primary assignee & distinct stage stakeholders
      const notifiedIds = new Set<string>();
      if (task.assignee) {
        const aId = task.assignee.toString();
        notifiedIds.add(aId);
        await NotificationService.createNotification({
          recipientId: aId,
          type: 'task_assigned',
          title: 'New Task Assigned',
          message: `You were assigned task "${task.title}" (${task.key})`,
          entityId: task._id.toString(),
          entityType: 'task',
        });

        EmailService.notifyTaskAssignment(
          task,
          aId,
          creatorId?.toString(),
          typeof req.headers.origin === 'string' ? req.headers.origin : undefined
        ).catch(console.error);
      }

      for (const st of task.stages || []) {
        if (st.assignee && !notifiedIds.has(st.assignee.toString())) {
          const sUid = st.assignee.toString();
          notifiedIds.add(sUid);
          await NotificationService.createNotification({
            recipientId: sUid,
            type: 'task_assigned',
            title: `Stage Assigned (${st.stakeholderRole || 'Stakeholder'})`,
            message: `You are assigned to stage "${st.title}" on "${task.title}" (${task.key})`,
            entityId: task._id.toString(),
            entityType: 'task',
          });
        }
      }

      const populatedCreated = await TaskController.populateTaskQuery(Task.findById(task._id)).lean();
      res.status(201).json({ success: true, data: enrichTaskWithStages(populatedCreated || task.toObject()) });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async updateTask(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const task = await Task.findById(req.params.id);
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      const updates = req.body;
      const prevStatus = task.status;
      const prevAssignee = task.assignee;
      const canFinalizeApproval = ['admin', 'manager', 'visitor'].includes(req.user?.role || '');

      if (updates.status === 'completed' && !canFinalizeApproval) {
        res.status(403).json({
          success: false,
          message:
            'Only a Manager or Admin can approve and finalize task completion. Move status to "Under Review" to request Manager sign-off.',
        });
        return;
      }

      if (!task.stages || task.stages.length === 0) {
        task.stages = buildDefaultStagesForStatus(prevStatus) as any;
      }

      // Track status change
      if (updates.status && updates.status !== prevStatus) {
        task.status = updates.status;
        if (updates.status === 'completed') {
          task.completedAt = new Date();
          task.remainingHours = 0;
          for (const st of task.stages) {
            if (st.status !== 'completed') {
              st.status = 'completed';
              st.completedAt = new Date();
              if (userId) st.completedBy = new mongoose.Types.ObjectId(userId);
            }
          }
        }
        task.activityHistory.push({
          action: 'status_change',
          performedBy: new mongoose.Types.ObjectId(userId),
          timestamp: new Date(),
          details: `Status changed from ${prevStatus} to ${updates.status}`,
        });
      }

      // Track assignee change
      if (updates.assignee !== undefined && String(updates.assignee) !== String(prevAssignee)) {
        task.assignee = updates.assignee ? new mongoose.Types.ObjectId(updates.assignee) : undefined;
        task.activityHistory.push({
          action: 'reassigned',
          performedBy: new mongoose.Types.ObjectId(userId),
          timestamp: new Date(),
          details: `Reassigned task`,
        });

        if (updates.assignee) {
          await NotificationService.createNotification({
            recipientId: updates.assignee,
            type: 'task_assigned',
            title: 'Task Reassigned',
            message: `You were assigned task "${task.title}" (${task.key})`,
            entityId: task._id.toString(),
            entityType: 'task',
          });

          EmailService.notifyTaskAssignment(
            task,
            updates.assignee.toString(),
            userId?.toString(),
            typeof req.headers.origin === 'string' ? req.headers.origin : undefined
          ).catch(console.error);
        }
      }

      // Apply other fields
      if (updates.title) task.title = updates.title;
      if (updates.description !== undefined) task.description = updates.description;
      if (updates.project && mongoose.Types.ObjectId.isValid(updates.project)) {
        task.project = new mongoose.Types.ObjectId(updates.project);
      }
      if (updates.department && mongoose.Types.ObjectId.isValid(updates.department)) {
        task.department = new mongoose.Types.ObjectId(updates.department);
      }
      if (updates.team !== undefined) {
        task.team =
          updates.team && mongoose.Types.ObjectId.isValid(updates.team)
            ? new mongoose.Types.ObjectId(updates.team)
            : undefined;
      }
      if (updates.priority) task.priority = updates.priority;
      if (updates.estimatedHours) task.estimatedHours = updates.estimatedHours;
      if (updates.remainingHours !== undefined) task.remainingHours = updates.remainingHours;
      if (updates.startDate) task.startDate = new Date(updates.startDate);
      if (updates.dueDate) task.dueDate = new Date(updates.dueDate);

      if (Array.isArray(updates.stages)) {
        task.stages = updates.stages.map((s: any, idx: number) => ({
          title: String(s.title).trim(),
          order: s.order || idx + 1,
          status: s.status === 'completed' ? 'completed' : 'pending',
          stakeholderRole: s.stakeholderRole?.trim() || 'Contributor',
          ...(s.assignee ? { assignee: new mongoose.Types.ObjectId(s.assignee) } : {}),
          ...(s.status === 'completed'
            ? { completedAt: s.completedAt || new Date(), completedBy: s.completedBy || (userId ? new mongoose.Types.ObjectId(userId) : undefined) }
            : {}),
        })) as any;
      }

      await task.save();
      memoryCache.flush();

      // Notify creator & assignee's manager on key corporate task transitions
      if (updates.status && updates.status !== prevStatus) {
        const actorName = `${req.user?.firstName || 'Team'} ${req.user?.lastName || 'Member'}`.trim();
        const notifyRecipients = new Set<string>();
        if (task.creator && task.creator.toString() !== userId?.toString()) {
          notifyRecipients.add(task.creator.toString());
        }
        if (task.assignee && task.assignee.toString() !== userId?.toString()) {
          notifyRecipients.add(task.assignee.toString());
        }
        if (task.assignee) {
          const assigneeDoc = await User.findById(task.assignee).select('managerId').lean();
          if (assigneeDoc?.managerId && assigneeDoc.managerId.toString() !== userId?.toString()) {
            notifyRecipients.add(assigneeDoc.managerId.toString());
          }
        }

        const isDone = updates.status === 'completed';
        const statusReadable = updates.status.replace(/_/g, ' ');
        for (const recId of notifyRecipients) {
          NotificationService.createNotification({
            recipientId: recId,
            type: isDone ? 'task_completed' : 'task_assigned',
            title: isDone ? `Task Completed: ${task.key}` : `Task Status Updated: ${task.key}`,
            message: `${actorName} marked "${task.title}" as ${statusReadable}.`,
            entityId: task._id.toString(),
            entityType: 'task',
          }).catch(() => null);
        }
      }

      const populatedUpdated = await TaskController.populateTaskQuery(Task.findById(task._id))
        .populate('comments.userId', 'firstName lastName email avatar')
        .populate('activityHistory.performedBy', 'firstName lastName')
        .lean();
      const enriched = enrichTaskWithStages(populatedUpdated || task.toObject());
      NotificationService.broadcastToRoom(`project:${task.project}`, 'task:updated', enriched);
      if (req.user?.organizationId) {
        NotificationService.broadcastToRoom(`org:${req.user.organizationId}`, 'task:updated', enriched);
      }

      res.status(200).json({ success: true, data: enriched });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async addComment(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { text } = req.body;
      const userId = req.user?._id;

      const task = await Task.findById(req.params.id);
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      const comment = {
        userId: new mongoose.Types.ObjectId(userId),
        text,
        createdAt: new Date(),
      };

      task.comments.push(comment as any);
      await task.save();

      res.status(201).json({ success: true, data: task.comments });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async toggleStage(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const { id, stageId } = req.params;
      const { status: requestedStatus, assignee: requestedAssignee, stakeholderRole, title: requestedTitle } = req.body || {};

      const task = await Task.findById(id);
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      if (!task.stages || task.stages.length === 0) {
        task.stages = buildDefaultStagesForStatus(task.status) as any;
      }

      const stage = task.stages.find(
        (s: any) => s._id?.toString() === stageId || String(s.order) === stageId
      );
      if (!stage) {
        res.status(404).json({ success: false, message: 'Task stage not found' });
        return;
      }

      const activityNotes: string[] = [];
      let newlyAssignedStakeholderId: string | null = null;

      if (
        ['employee', 'visitor'].includes(req.user?.role || '') &&
        (requestedTitle !== undefined || stakeholderRole !== undefined || requestedAssignee !== undefined)
      ) {
        res.status(403).json({
          success: false,
          message: 'Only Managers, Team Leads, or Admins can modify stage titles, roles, or reassign stakeholders.',
        });
        return;
      }

      if (requestedTitle && String(requestedTitle).trim()) {
        stage.title = String(requestedTitle).trim();
      }
      if (stakeholderRole !== undefined) {
        stage.stakeholderRole = String(stakeholderRole || 'Contributor').trim();
      }
      if (requestedAssignee !== undefined) {
        const prevStageAssignee = stage.assignee ? stage.assignee.toString() : null;
        stage.assignee = requestedAssignee ? new mongoose.Types.ObjectId(requestedAssignee) : undefined;
        if (requestedAssignee && requestedAssignee !== prevStageAssignee) {
          newlyAssignedStakeholderId = requestedAssignee;
          activityNotes.push(`assigned stage "${stage.title}" (${stage.stakeholderRole || 'Stakeholder'})`);
        } else if (!requestedAssignee && prevStageAssignee) {
          activityNotes.push(`cleared stakeholder on stage "${stage.title}"`);
        }
      }

      let transitionResult: ReturnType<typeof TaskController.applyStageWorkflowTransition> | null = null;
      if (requestedStatus !== undefined || (requestedAssignee === undefined && stakeholderRole === undefined && requestedTitle === undefined)) {
        const nextStatus: 'pending' | 'submitted' | 'completed' =
          requestedStatus || (stage.status === 'completed' ? 'pending' : 'completed');

        transitionResult = TaskController.applyStageWorkflowTransition({
          stage,
          allStages: task.stages as any[],
          taskAssigneeId: task.assignee ? String(task.assignee) : undefined,
          actorId: String(userId || ''),
          actorRole: req.user?.role || 'employee',
          isVisitor: req.user?.isVisitor,
          requestedStatus: nextStatus,
          note: req.body?.note,
        });

        if (!transitionResult.ok) {
          res.status(transitionResult.httpStatus || 400).json({
            success: false,
            message: transitionResult.error || 'Cannot update stage status',
          });
          return;
        }
        if (transitionResult.noteLabel) {
          activityNotes.push(transitionResult.noteLabel);
        }
      }

      const { summary, orderedStages, allNonApprovalDone } = TaskController.syncTaskProgressState(task);

      if (userId && !req.user?.isVisitor && activityNotes.length > 0) {
        task.activityHistory.push({
          action: 'stage_update',
          performedBy: new mongoose.Types.ObjectId(userId),
          timestamp: new Date(),
          details: `${activityNotes.join('; ')} (${summary.completedStages}/${summary.totalStages} Done • ${summary.percentage}% complete)`,
        });
      }

      await task.save();
      await TaskController.syncProjectCompletion(task.project);
      memoryCache.flush();

      if (newlyAssignedStakeholderId) {
        await NotificationService.createNotification({
          recipientId: newlyAssignedStakeholderId,
          type: 'task_assigned',
          title: `Stage Stakeholder Assigned`,
          message: `You were assigned stage "${stage.title}" (${stage.stakeholderRole || 'Stakeholder'}) on "${task.title}" (${task.key})`,
          entityId: task._id.toString(),
          entityType: 'task',
        });
      }

      if (stage.status === 'completed') {
        const actorName = `${req.user?.firstName || 'Team'} ${req.user?.lastName || 'Member'}`.trim();
        const allDone = summary.completedStages === summary.totalStages && summary.totalStages > 0;
        const finalSignoffStage = orderedStages[orderedStages.length - 1];
        const recipients = new Set<string>();
        if (task.creator && task.creator.toString() !== userId?.toString()) {
          recipients.add(task.creator.toString());
        }
        if (task.assignee && task.assignee.toString() !== userId?.toString()) {
          recipients.add(task.assignee.toString());
        }
        if (transitionResult?.priorSubmitterId && transitionResult.priorSubmitterId !== userId?.toString()) {
          recipients.add(transitionResult.priorSubmitterId);
        }
        if (finalSignoffStage?.assignee && finalSignoffStage.assignee.toString() !== userId?.toString()) {
          recipients.add(finalSignoffStage.assignee.toString());
        }
        if (task.assignee) {
          const assigneeDoc = await User.findById(task.assignee).select('managerId').lean();
          if (assigneeDoc?.managerId && assigneeDoc.managerId.toString() !== userId?.toString()) {
            recipients.add(assigneeDoc.managerId.toString());
          }
        }
        for (const recId of recipients) {
          NotificationService.createNotification({
            recipientId: recId,
            type: 'task_completed',
            title: allDone
              ? `Task Approved & Completed: ${task.key}`
              : allNonApprovalDone
              ? `Ready for Manager Approval: ${task.key}`
              : `Stage Accepted & Done: ${task.key}`,
            message: allDone
              ? `${actorName} approved & finalized all ${summary.totalStages} stages on "${task.title}".`
              : allNonApprovalDone
              ? `${actorName} accepted execution stages on "${task.title}". Waiting for Manager final review & sign-off.`
              : `${actorName} accepted & marked stage "${stage.title}" Done (${summary.completedStages}/${summary.totalStages}) on "${task.title}".`,
            entityId: task._id.toString(),
            entityType: 'task',
          }).catch(() => null);
        }
      } else if (stage.status === 'submitted') {
        const actorName = `${req.user?.firstName || 'Team'} ${req.user?.lastName || 'Member'}`.trim();
        await TaskController.dispatchStageSubmissionAlerts({
          task,
          stage,
          actorId: String(userId || ''),
          actorName,
          actorRole: stage.submittedRole || req.user?.role || 'employee',
          note: req.body?.note,
          attachmentName: stage.submittedAttachment?.name,
          requestOrigin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
        });
      } else if (transitionResult?.outcome === 'returned' && transitionResult.priorSubmitterId && transitionResult.priorSubmitterId !== userId?.toString()) {
        const actorName = `${req.user?.firstName || 'Reviewer'} ${req.user?.lastName || ''}`.trim();
        NotificationService.createNotification({
          recipientId: transitionResult.priorSubmitterId,
          type: 'system',
          title: `Revision Requested: ${task.key}`,
          message: `${actorName} returned stage "${stage.title}" on "${task.title}" for updates.`,
          entityId: task._id.toString(),
          entityType: 'task',
        }).catch(() => null);
      }

      const populated = await TaskController.populateTaskQuery(Task.findById(task._id))
        .populate('comments.userId', 'firstName lastName email avatar')
        .populate('activityHistory.performedBy', 'firstName lastName')
        .lean();

      const enriched = enrichTaskWithStages(populated || task.toObject());
      NotificationService.broadcastToRoom(`project:${task.project}`, 'task:updated', enriched);
      if (req.user?.organizationId) {
        NotificationService.broadcastToRoom(`org:${req.user.organizationId}`, 'task:updated', enriched);
      }

      res.status(200).json({ success: true, data: enriched });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async addStage(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const { id } = req.params;
      const title = String(req.body?.title || '').trim();
      const assigneeId = req.body?.assignee || undefined;
      const stakeholderRole = req.body?.stakeholderRole?.trim() || 'Contributor';

      const task = await Task.findById(id);
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      if (!task.stages || task.stages.length === 0) {
        task.stages = buildDefaultStagesForStatus(task.status) as any;
      }

      const maxOrder = task.stages.reduce((m, s) => Math.max(m, s.order || 0), 0);
      task.stages.push({
        title,
        order: maxOrder + 1,
        status: 'pending',
        stakeholderRole,
        ...(assigneeId ? { assignee: new mongoose.Types.ObjectId(assigneeId) } : {}),
      } as any);

      TaskController.syncTaskProgressState(task);

      if (userId && !req.user?.isVisitor) {
        task.activityHistory.push({
          action: 'stage_added',
          performedBy: new mongoose.Types.ObjectId(userId),
          timestamp: new Date(),
          details: `Added pending stage "${title}" (${stakeholderRole})`,
        });
      }

      await task.save();
      await TaskController.syncProjectCompletion(task.project);
      memoryCache.flush();

      if (assigneeId) {
        await NotificationService.createNotification({
          recipientId: assigneeId,
          type: 'task_assigned',
          title: `Stage Stakeholder Assigned`,
          message: `You were assigned stage "${title}" (${stakeholderRole}) on "${task.title}" (${task.key})`,
          entityId: task._id.toString(),
          entityType: 'task',
        });
      }

      const populated = await TaskController.populateTaskQuery(Task.findById(task._id))
        .populate('comments.userId', 'firstName lastName email avatar')
        .populate('activityHistory.performedBy', 'firstName lastName')
        .lean();

      res.status(201).json({ success: true, data: enrichTaskWithStages(populated || task.toObject()) });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async removeStage(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id, stageId } = req.params;
      const task = await Task.findById(id);
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      if (!task.stages || task.stages.length <= 1) {
        res.status(400).json({ success: false, message: 'A task must retain at least one stage' });
        return;
      }

      task.stages = task.stages.filter(
        (s: any) => s._id?.toString() !== stageId && String(s.order) !== stageId
      ) as any;
      task.stages.forEach((s: any, idx: number) => {
        s.order = idx + 1;
      });

      TaskController.syncTaskProgressState(task);

      await task.save();
      await TaskController.syncProjectCompletion(task.project);
      memoryCache.flush();

      const populated = await TaskController.populateTaskQuery(Task.findById(task._id))
        .populate('comments.userId', 'firstName lastName email avatar')
        .populate('activityHistory.performedBy', 'firstName lastName')
        .lean();

      res.status(200).json({ success: true, data: enrichTaskWithStages(populated || task.toObject()) });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async addStageComment(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const { id, stageId } = req.params;
      const rawText = String(req.body?.text || '').trim();
      const imageUrl = req.body?.imageUrl ? String(req.body.imageUrl) : undefined;
      const reasonType: 'update' | 'delay' | 'blocker' = req.body?.reasonType || 'update';

      const task = await Task.findById(id);
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      if (!task.stages || task.stages.length === 0) {
        task.stages = buildDefaultStagesForStatus(task.status) as any;
      }

      const stage = task.stages.find(
        (s: any) => s._id?.toString() === stageId || String(s.order) === stageId
      );
      if (!stage) {
        res.status(404).json({ success: false, message: 'Task stage not found' });
        return;
      }

      const commentText = rawText || 'Image evidence attached.';
      if (!stage.comments) {
        stage.comments = [];
      }

      stage.comments.push({
        userId: new mongoose.Types.ObjectId(userId),
        text: commentText,
        ...(imageUrl ? { imageUrl } : {}),
        reasonType,
        createdAt: new Date(),
      } as any);

      if (userId && !req.user?.isVisitor) {
        const tagLabel =
          reasonType === 'blocker' ? 'Blocker / Difficulty' : reasonType === 'delay' ? 'Delay Note' : 'Update';
        task.activityHistory.push({
          action: 'stage_comment',
          performedBy: new mongoose.Types.ObjectId(userId),
          timestamp: new Date(),
          details: `[${tagLabel}] Stage "${stage.title}": ${commentText.slice(0, 140)}`,
        });
      }

      await task.save();
      memoryCache.flush();

      const notifyRecipients = new Set<string>();
      if (task.creator && task.creator.toString() !== userId?.toString()) {
        notifyRecipients.add(task.creator.toString());
      }
      if (task.assignee && task.assignee.toString() !== userId?.toString()) {
        notifyRecipients.add(task.assignee.toString());
      }
      for (const recipientId of notifyRecipients) {
        NotificationService.createNotification({
          recipientId,
          type: 'system',
          title:
            reasonType === 'blocker' || reasonType === 'delay'
              ? `Stage ${reasonType === 'blocker' ? 'Blocker' : 'Delay'}: ${task.key}`
              : `Stage Note Added: ${task.key}`,
          message: `Stage "${stage.title}" updated on "${task.title}": ${commentText.slice(0, 120)}`,
          entityId: task._id.toString(),
          entityType: 'task',
        }).catch((err) => console.warn('[Task] Stage comment notification error:', err.message));
      }

      const populated = await TaskController.populateTaskQuery(Task.findById(task._id))
        .populate('comments.userId', 'firstName lastName email avatar')
        .populate('activityHistory.performedBy', 'firstName lastName')
        .lean();

      const enriched = enrichTaskWithStages(populated || task.toObject());
      NotificationService.broadcastToRoom(`project:${task.project}`, 'task:updated', enriched);
      if (req.user?.organizationId) {
        NotificationService.broadcastToRoom(`org:${req.user.organizationId}`, 'task:updated', enriched);
      }

      res.status(201).json({ success: true, data: enriched });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async addAttachment(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?._id;
      const task = await Task.findById(req.params.id);
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      const [normalized] = TaskController.normalizeAttachments([req.body], userId);
      if (!normalized) {
        res.status(400).json({ success: false, message: 'Valid attachment payload required' });
        return;
      }

      task.attachments = task.attachments || [];
      task.attachments.push(normalized as any);

      if (userId && !req.user?.isVisitor) {
        task.activityHistory.push({
          action: 'attachment_added',
          performedBy: new mongoose.Types.ObjectId(userId),
          timestamp: new Date(),
          details: `Attached clearance file "${normalized.name}" (${normalized.fileType})`,
        });
      }

      await task.save();
      memoryCache.flush();

      if (task.assignee && task.assignee.toString() !== userId?.toString()) {
        NotificationService.createNotification({
          recipientId: task.assignee.toString(),
          type: 'system',
          title: `Reference File Added: ${task.key}`,
          message: `"${normalized.name}" was attached to task "${task.title}" for clarity.`,
          entityId: task._id.toString(),
          entityType: 'task',
        }).catch(() => null);
      }

      const populated = await TaskController.populateTaskQuery(Task.findById(task._id))
        .populate('comments.userId', 'firstName lastName email avatar')
        .populate('activityHistory.performedBy', 'firstName lastName')
        .lean();
      res.status(201).json({ success: true, data: enrichTaskWithStages(populated || task.toObject()) });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async removeAttachment(req: AuthRequest, res: Response): Promise<void> {
    try {
      const { id, attachmentId } = req.params;
      const task = await Task.findById(id);
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      const beforeLen = (task.attachments || []).length;
      task.attachments = (task.attachments || []).filter(
        (a: any) => a._id?.toString() !== attachmentId
      ) as any;

      if (task.attachments.length === beforeLen) {
        res.status(404).json({ success: false, message: 'Attachment not found' });
        return;
      }

      await task.save();
      memoryCache.flush();

      const populated = await TaskController.populateTaskQuery(Task.findById(task._id))
        .populate('comments.userId', 'firstName lastName email avatar')
        .populate('activityHistory.performedBy', 'firstName lastName')
        .lean();
      res.status(200).json({ success: true, data: enrichTaskWithStages(populated || task.toObject()) });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  /**
   * POST /api/v1/tasks/:id/submit-work
   * Allows assignee/employee/lead to submit an updated deliverable (e.g. edited Excel sheet),
   * optionally mark their stage Done, advance task to Under Review, notify leadership,
   * and send the updated file directly in Team Chat to the chosen Manager / Team Lead / peer.
   */
  static async submitWork(req: AuthRequest, res: Response): Promise<void> {
    try {
      const userId = String(req.user!._id);
      const actorName = `${req.user?.firstName || 'Team'} ${req.user?.lastName || 'Member'}`.trim();
      const { attachment, stageId, markStageDone = true, recipientId, sendToChat = true, note = '', hoursLogged } =
        req.body || {};

      const task = await Task.findById(req.params.id);
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      if (!task.stages || task.stages.length === 0) {
        task.stages = buildDefaultStagesForStatus(task.status) as any;
      }

      // 1. Attach updated deliverable if provided
      let savedAttachment: any = null;
      if (attachment?.name && attachment?.url) {
        const [normalized] = TaskController.normalizeAttachments([attachment], userId);
        if (normalized) {
          task.attachments = task.attachments || [];
          task.attachments.push(normalized as any);
          savedAttachment = normalized;
        }
      }

      // 2. Apply sequential multi-tier acceptance/completion on chosen stage
      const orderedStages = [...(task.stages || [])].sort((a: any, b: any) => (a.order || 0) - (b.order || 0));
      const canFinalizeApproval = ['admin', 'manager'].includes(req.user?.role || '');

      let affectedStage: any = null;
      let transitionOutcome: string | undefined;
      if (markStageDone) {
        let targetStage = stageId
          ? task.stages.find((s: any) => s._id?.toString() === stageId || String(s.order) === stageId)
          : undefined;

        if (!targetStage) {
          // Sequential first incomplete stage (so employee/lead doesn't skip ahead)
          targetStage = orderedStages.find((s: any) => s.status !== 'completed');
        }

        if (targetStage) {
          if (isManagerApprovalStage(targetStage as any, orderedStages) && !canFinalizeApproval) {
            if (stageId) {
              res.status(403).json({
                success: false,
                message:
                  'Only a Manager or Admin can approve the Final Review & Sign-off stage.',
              });
              return;
            }
          } else {
            const transition = TaskController.applyStageWorkflowTransition({
              stage: targetStage,
              allStages: orderedStages,
              taskAssigneeId: task.assignee ? String(task.assignee) : undefined,
              actorId: userId,
              actorRole: req.user?.role || 'employee',
              isVisitor: req.user?.isVisitor,
              requestedStatus: 'completed',
              note,
            });
            if (!transition.ok) {
              res.status(transition.httpStatus || 400).json({
                success: false,
                message: transition.error || 'Cannot submit stage update',
              });
              return;
            }
            transitionOutcome = transition.outcome;
            if (savedAttachment) {
              targetStage.submittedAttachment = {
                name: savedAttachment.name,
                url: savedAttachment.url,
                mimeType: savedAttachment.mimeType,
                fileType: savedAttachment.fileType,
                size: savedAttachment.size,
              };
            }
            if (note && String(note).trim() && mongoose.Types.ObjectId.isValid(userId)) {
              targetStage.comments = targetStage.comments || [];
              targetStage.comments.push({
                userId: new mongoose.Types.ObjectId(userId),
                text: String(note).trim(),
                reasonType: 'update',
                createdAt: new Date(),
              } as any);
            }
            affectedStage = targetStage;
          }
        }
      }

      // 3. Recompute stage summary & sync overall task progress, remainingHours, and workflow status
      const { summary, orderedStages: updatedOrdered, allNonApprovalDone } = TaskController.syncTaskProgressState(task);

      let loggedHoursEntry: number | null = null;
      const numericHours = typeof hoursLogged === 'number' ? hoursLogged : Number(hoursLogged);
      if (
        !req.user?.isVisitor &&
        hoursLogged !== undefined &&
        hoursLogged !== null &&
        Number.isFinite(numericHours) &&
        numericHours >= 0.25 &&
        numericHours <= 24
      ) {
        const roundedHours = Math.round(numericHours * 10) / 10;
        const tsDescription = [
          affectedStage ? `[Stage ${affectedStage.order}: ${affectedStage.title}]` : '',
          note && String(note).trim()
            ? String(note).trim()
            : savedAttachment
            ? `Submitted deliverable "${savedAttachment.name}"`
            : `Completed work submission on ${task.key}`,
        ]
          .filter(Boolean)
          .join(' ')
          .slice(0, 500);

        await Timesheet.create({
          employeeId: new mongoose.Types.ObjectId(userId),
          taskId: task._id,
          projectId: task.project,
          date: new Date(),
          hoursLogged: roundedHours,
          description: tsDescription,
          status: 'submitted',
          submittedAt: new Date(),
        });
        loggedHoursEntry = roundedHours;
      }

      if (!req.user?.isVisitor) {
        const parts: string[] = [];
        if (savedAttachment) parts.push(`submitted updated file "${savedAttachment.name}"`);
        if (affectedStage) {
          parts.push(
            affectedStage.status === 'completed'
              ? `marked stage "${affectedStage.title}" Done ✓ (${summary.percentage}%)`
              : `submitted stage "${affectedStage.title}" for acceptance`
          );
        }
        if (loggedHoursEntry !== null) parts.push(`logged ${loggedHoursEntry}h for timesheet review`);
        if (note && String(note).trim()) parts.push(`note: "${String(note).trim().slice(0, 120)}"`);
        task.activityHistory.push({
          action: 'deliverable_submitted',
          performedBy: new mongoose.Types.ObjectId(userId),
          timestamp: new Date(),
          details: parts.length > 0 ? parts.join(' • ') : 'Submitted work update',
        });
      }

      await task.save();
      await TaskController.syncProjectCompletion(task.project);
      memoryCache.flush();

      // 4. Resolve notification & Team Chat recipients (explicit choice OR creator/lead/manager)
      const finalSignoffStage = updatedOrdered[updatedOrdered.length - 1];
      const leadStage = updatedOrdered[0];
      const orgIdStr = req.user!.organizationId ? String(req.user!.organizationId) : '';

      const notifyRecipients = new Set<string>();
      if (recipientId && mongoose.Types.ObjectId.isValid(recipientId) && recipientId !== userId) {
        notifyRecipients.add(String(recipientId));
      }
      if (task.creator && task.creator.toString() !== userId) {
        notifyRecipients.add(task.creator.toString());
      }
      if (leadStage?.assignee && leadStage.assignee.toString() !== userId) {
        notifyRecipients.add(leadStage.assignee.toString());
      }
      if (finalSignoffStage?.assignee && finalSignoffStage.assignee.toString() !== userId) {
        notifyRecipients.add(finalSignoffStage.assignee.toString());
      }
      if (task.assignee) {
        const assigneeDoc = await User.findById(task.assignee).select('managerId').lean();
        if (assigneeDoc?.managerId && assigneeDoc.managerId.toString() !== userId) {
          notifyRecipients.add(assigneeDoc.managerId.toString());
        }
      }

      const stageIsDone = affectedStage?.status === 'completed';
      if (affectedStage?.status === 'submitted') {
        await TaskController.dispatchStageSubmissionAlerts({
          task,
          stage: affectedStage,
          actorId: userId,
          actorName,
          actorRole: affectedStage.submittedRole || req.user?.role || 'employee',
          explicitRecipientId: recipientId ? String(recipientId) : undefined,
          note: note ? String(note).trim() : undefined,
          attachmentName: savedAttachment?.name,
          requestOrigin: typeof req.headers.origin === 'string' ? req.headers.origin : undefined,
        });
      } else {
        const notifTitle = affectedStage
          ? allNonApprovalDone
            ? `Work Accepted for Final Approval: ${task.key}`
            : `Stage Accepted & Done: ${task.key}`
          : `Updated File Submitted: ${task.key}`;
        const notifMsg = `${actorName} ${
          savedAttachment ? `returned updated "${savedAttachment.name}"` : 'submitted work'
        }${affectedStage ? ` and marked "${affectedStage.title}" Done ✓` : ''} on "${task.title}".${
          note ? ` Note: ${String(note).trim().slice(0, 100)}` : ''
        }`;

        for (const recId of notifyRecipients) {
          NotificationService.createNotification({
            recipientId: recId,
            type: stageIsDone ? 'task_completed' : 'system',
            title: notifTitle,
            message: notifMsg,
            entityId: task._id.toString(),
            entityType: 'task',
          }).catch(() => null);
        }
      }

      // 5. Optionally send directly back via Team Chat so Manager / Team Lead / colleague receives it in inbox
      let chatRecipientId =
        recipientId && mongoose.Types.ObjectId.isValid(recipientId) && recipientId !== userId
          ? String(recipientId)
          : '';
      if (!chatRecipientId) {
        chatRecipientId =
          (leadStage?.assignee && leadStage.assignee.toString() !== userId ? leadStage.assignee.toString() : '') ||
          (task.creator && task.creator.toString() !== userId ? task.creator.toString() : '') ||
          (finalSignoffStage?.assignee && finalSignoffStage.assignee.toString() !== userId
            ? finalSignoffStage.assignee.toString()
            : '') ||
          Array.from(notifyRecipients)[0] ||
          '';
      }

      let chatDeliveredTo: string | null = null;
      if (sendToChat && chatRecipientId && orgIdStr && !req.user?.isVisitor) {
        const chatAttachments =
          savedAttachment && ['pdf', 'excel', 'image'].includes(savedAttachment.fileType)
            ? [
                {
                  name: savedAttachment.name,
                  url: savedAttachment.url,
                  mimeType: savedAttachment.mimeType || 'application/octet-stream',
                  fileType: savedAttachment.fileType,
                  size: savedAttachment.size,
                },
              ]
            : [];

        const chatText = [
          `Submitted ${savedAttachment ? `updated file "${savedAttachment.name}"` : 'work update'} for **${task.key}** (${task.title}).`,
          affectedStage
            ? affectedStage.status === 'completed'
              ? `Stage marked Done ✓: **${affectedStage.title}**.`
              : `Stage submitted for acceptance: **${affectedStage.title}**.`
            : '',
          note && String(note).trim() ? `Update note: ${String(note).trim()}` : '',
        ]
          .filter(Boolean)
          .join(' ');

        const chatMsg = await TeamMessage.create({
          organizationId: orgIdStr,
          senderId: userId,
          recipientId: chatRecipientId,
          text: chatText,
          taskRef: {
            taskId: task._id,
            key: task.key,
            title: task.title,
          },
          attachments: chatAttachments,
          isRead: false,
        });

        const chatPayload = {
          id: chatMsg._id.toString(),
          senderId: userId,
          recipientId: chatRecipientId,
          text: chatMsg.text,
          taskRef: chatMsg.taskRef || null,
          attachments: chatMsg.attachments,
          isRead: false,
          createdAt: chatMsg.createdAt,
        };
        NotificationService.broadcastToRoom(`user:${chatRecipientId}`, 'chat:message', chatPayload);
        NotificationService.broadcastToRoom(`user:${userId}`, 'chat:message', chatPayload);
        chatDeliveredTo = chatRecipientId;
      }

      const populated = await TaskController.populateTaskQuery(Task.findById(task._id))
        .populate('comments.userId', 'firstName lastName email avatar')
        .populate('activityHistory.performedBy', 'firstName lastName')
        .lean();

      const enriched = enrichTaskWithStages(populated || task.toObject());
      NotificationService.broadcastToRoom(`project:${task.project}`, 'task:updated', enriched);
      if (req.user?.organizationId) {
        NotificationService.broadcastToRoom(`org:${req.user.organizationId}`, 'task:updated', enriched);
      }

      res.status(200).json({
        success: true,
        data: enriched,
        meta: {
          completedStageTitle: affectedStage?.status === 'completed' ? affectedStage.title : null,
          submittedStageTitle: affectedStage?.status === 'submitted' ? affectedStage.title : null,
          transitionOutcome: transitionOutcome || null,
          loggedHours: loggedHoursEntry,
          chatDeliveredTo,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async deleteTask(req: AuthRequest, res: Response): Promise<void> {
    try {
      const task = await Task.findById(req.params.id);
      if (!task) {
        res.status(404).json({ success: false, message: 'Task not found' });
        return;
      }

      if (!TaskController.canUserAccessTask(task, req.user)) {
        res.status(403).json({
          success: false,
          message: 'Access restricted: you can only access tasks assigned to you.',
        });
        return;
      }

      const deletedId = task._id.toString();
      const deletedKey = task.key;
      const projectId = task.project?.toString();

      await Promise.all([
        Task.findByIdAndDelete(task._id),
        TaskAssignmentHistory.deleteMany({ taskId: task._id }),
        Timesheet.deleteMany({ taskId: task._id }),
        Notification.deleteMany({ entityId: task._id, entityType: 'task' }),
        DoubtSession.updateMany({ taskId: task._id }, { $unset: { taskId: 1 } }),
        TeamMessage.updateMany({ taskId: task._id }, { $unset: { taskId: 1 } }),
      ]);
      memoryCache.flush();

      const deletedPayload = { taskId: deletedId, key: deletedKey, projectId };
      if (projectId) {
        NotificationService.broadcastToRoom(`project:${projectId}`, 'task:deleted', deletedPayload);
      }
      if (req.user?.organizationId) {
        NotificationService.broadcastToRoom(`org:${req.user.organizationId}`, 'task:deleted', deletedPayload);
      }

      res.status(200).json({ success: true, message: 'Task deleted permanently across database and portals' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

