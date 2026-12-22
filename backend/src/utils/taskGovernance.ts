import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Team } from '../models/Team.js';
import { Project } from '../models/Project.js';
import { classifySpecialization, resolveBestManagerForEmployee } from './roleSpecialization.js';
import {
  StageLike,
  assignLeadReviewStage,
  assignManagerSignoffStage,
} from './taskStages.js';

export function isManagerApprovalStage(stage: StageLike, allStages: StageLike[] = []): boolean {
  const ordered = [...allStages].sort((a, b) => (a.order || 0) - (b.order || 0));
  const titleMatch = /review|sign-off|approval/i.test(stage?.title || '');
  const isFinalMultiStage =
    ordered.length >= 2 &&
    ((stage?._id && ordered[ordered.length - 1]?._id?.toString() === stage._id.toString()) ||
      ordered[ordered.length - 1]?.order === stage?.order);
  return titleMatch || isFinalMultiStage;
}

export async function ensureTaskLeadAndManagerInvolvement(opts: {
  organizationId?: string;
  taskTitle?: string;
  projectId?: any;
  departmentId?: any;
  teamId?: any;
  assigneeId?: any;
  actorId?: string;
  actorRole?: string;
  stages: StageLike[];
}): Promise<{
  leadAssigned: boolean;
  leadId?: string;
  leadStageTitle?: string;
  managerAssigned: boolean;
  managerId?: string;
  managerStageTitle?: string;
  notes: string[];
}> {
  const notes: string[] = [];
  let resolvedLeadId: string | undefined;
  let resolvedManagerId: string | undefined;

  const orgObjectId = opts.organizationId ? new mongoose.Types.ObjectId(opts.organizationId) : undefined;

  const [projectDoc, teamDoc, assigneeDoc] = await Promise.all([
    opts.projectId
      ? Project.findById(opts.projectId).select('managerId departmentId teamId organizationId').lean()
      : Promise.resolve(null),
    opts.teamId
      ? Team.findById(opts.teamId).select('leadId departmentId').lean()
      : Promise.resolve(null),
    opts.assigneeId
      ? User.findById(opts.assigneeId).select('managerId departmentId title role organizationId').lean()
      : Promise.resolve(null),
  ]);

  const effectiveOrgId =
    orgObjectId ||
    (projectDoc as any)?.organizationId ||
    (assigneeDoc as any)?.organizationId;
  const scopedFilter: any = { isActive: true };
  if (effectiveOrgId) scopedFilter.organizationId = effectiveOrgId;

  const [managers, leads] = await Promise.all([
    User.find({ ...scopedFilter, role: 'manager' }).populate('departmentId', 'name').lean(),
    User.find({ ...scopedFilter, role: 'lead' }).populate('departmentId', 'name').lean(),
  ]);

  // 1. Resolve Team Lead for Stage 1 (Requirements & Scope / Lead involvement)
  if (opts.actorRole === 'lead' && opts.actorId) {
    resolvedLeadId = opts.actorId;
  } else if (assigneeDoc?.role === 'lead' && opts.assigneeId) {
    resolvedLeadId = opts.assigneeId.toString();
  } else if (teamDoc?.leadId) {
    resolvedLeadId = teamDoc.leadId.toString();
  } else if (leads.length > 0) {
    const deptStr =
      opts.departmentId?.toString() ||
      (projectDoc?.departmentId as any)?.toString() ||
      (assigneeDoc?.departmentId as any)?.toString();
    const taskSpec = classifySpecialization(opts.taskTitle || '', undefined);
    const specLead = leads.find(
      (l: any) => classifySpecialization(l.title, l.departmentId?.name) === taskSpec
    );
    const deptLead = deptStr
      ? leads.find((l: any) => l.departmentId?._id?.toString() === deptStr)
      : undefined;
    resolvedLeadId = (specLead || deptLead || leads[0])._id.toString();
  }

  let leadRes: { assigned: boolean; stageTitle?: string } = { assigned: false };
  if (resolvedLeadId) {
    leadRes = assignLeadReviewStage(opts.stages, new mongoose.Types.ObjectId(resolvedLeadId));
    if (leadRes.assigned) {
      notes.push(`Team Lead assigned to "${leadRes.stageTitle}"`);
    }
  }

  // 2. Resolve Manager for Stage 4 (Final Review & Sign-off / Approval)
  if (opts.actorRole === 'manager' && opts.actorId) {
    resolvedManagerId = opts.actorId;
  } else if (assigneeDoc?.managerId) {
    resolvedManagerId = assigneeDoc.managerId.toString();
  } else if (projectDoc?.managerId) {
    resolvedManagerId = projectDoc.managerId.toString();
  } else if (managers.length > 0) {
    const deptStr =
      opts.departmentId?.toString() ||
      (projectDoc?.departmentId as any)?.toString() ||
      (assigneeDoc?.departmentId as any)?.toString();
    const bestMgr = resolveBestManagerForEmployee(
      {
        title: assigneeDoc?.title || opts.taskTitle || '',
        departmentId: deptStr,
      },
      managers
    );
    resolvedManagerId = (bestMgr || managers[0])._id.toString();
  }

  let mgrRes: { assigned: boolean; stageTitle?: string } = { assigned: false };
  if (resolvedManagerId) {
    mgrRes = assignManagerSignoffStage(opts.stages, new mongoose.Types.ObjectId(resolvedManagerId));
    if (mgrRes.assigned) {
      notes.push(`Manager assigned for final approval on "${mgrRes.stageTitle}"`);
    }
  }

  // 3. Ensure Primary Task Assignee also owns an execution stage (so their work is visible in Stages)
  if (opts.assigneeId && Array.isArray(opts.stages) && opts.stages.length >= 2) {
    const assigneeStr = opts.assigneeId.toString();
    const alreadyOwnsStage = opts.stages.some(
      (s) => s.assignee && s.assignee.toString() === assigneeStr
    );
    if (!alreadyOwnsStage) {
      const ordered = [...opts.stages].sort((a, b) => (a.order || 0) - (b.order || 0));
      const execStage =
        ordered.find(
          (s, idx) =>
            idx > 0 &&
            idx < ordered.length - 1 &&
            s.status !== 'completed' &&
            !s.submittedBy &&
            !s.completedBy &&
            (/implementation|build|develop|api|ui/i.test(s.title) || idx === 1)
        ) ||
        ordered.find((s, idx) => idx > 0 && idx < ordered.length - 1 && s.status !== 'completed');

      if (execStage) {
        execStage.assignee = new mongoose.Types.ObjectId(assigneeStr);
        notes.push(`Primary assignee linked to "${execStage.title}"`);
      }
    }
  }

  return {
    leadAssigned: leadRes.assigned,
    leadId: resolvedLeadId,
    leadStageTitle: leadRes.stageTitle,
    managerAssigned: mgrRes.assigned,
    managerId: resolvedManagerId,
    managerStageTitle: mgrRes.stageTitle,
    notes,
  };
}
