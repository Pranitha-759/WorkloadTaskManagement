import { TaskStatus } from '../models/Task.js';

export const DEFAULT_STAGE_TEMPLATES = [
  { title: 'Requirements & Scope', stakeholderRole: 'Product / Lead' },
  { title: 'Core Implementation', stakeholderRole: 'Developer' },
  { title: 'Testing & QA Verification', stakeholderRole: 'QA Engineer' },
  { title: 'Final Review & Sign-off', stakeholderRole: 'Stakeholder' },
];

export const DEFAULT_STAGE_TITLES = DEFAULT_STAGE_TEMPLATES.map((t) => t.title);

export interface StageLike {
  _id?: any;
  title: string;
  order: number;
  status: 'pending' | 'submitted' | 'completed';
  assignee?: any;
  stakeholderRole?: string;
  submittedAt?: Date | string;
  submittedBy?: any;
  submittedRole?: string;
  submissionNote?: string;
  completedAt?: Date | string;
  completedBy?: any;
}

export interface StageSummary {
  totalStages: number;
  completedStages: number;
  submittedStages: number;
  pendingStages: number;
  lastCompletedStage: string | null;
  nextPendingStage: string | null;
  pendingStageTitles: string[];
  percentage: number;
}

/**
 * Generate default ordered execution stages aligned with an initial or legacy task status.
 */
export function buildDefaultStagesForStatus(
  taskStatus?: TaskStatus | string,
  titlesOrTemplates: (string | { title: string; stakeholderRole?: string; assignee?: any })[] = DEFAULT_STAGE_TEMPLATES
): StageLike[] {
  const normalized = titlesOrTemplates.map((item, idx) =>
    typeof item === 'string'
      ? {
          title: item,
          stakeholderRole: DEFAULT_STAGE_TEMPLATES[idx]?.stakeholderRole || 'Contributor',
          assignee: undefined,
        }
      : {
          title: item.title,
          stakeholderRole: item.stakeholderRole || DEFAULT_STAGE_TEMPLATES[idx]?.stakeholderRole || 'Contributor',
          assignee: item.assignee,
        }
  );

  const completedCount =
    taskStatus === 'completed'
      ? normalized.length
      : taskStatus === 'under_review'
      ? Math.max(0, normalized.length - 1)
      : taskStatus === 'in_progress'
      ? Math.min(2, Math.max(1, Math.floor(normalized.length / 2)))
      : taskStatus === 'blocked'
      ? Math.min(1, normalized.length)
      : 0;

  return normalized.map((item, idx) => ({
    title: item.title,
    order: idx + 1,
    status: idx < completedCount ? 'completed' : 'pending',
    stakeholderRole: item.stakeholderRole,
    ...(item.assignee ? { assignee: item.assignee } : {}),
    ...(idx < completedCount ? { completedAt: new Date() } : {}),
  }));
}

/**
 * Compute stage-level completion metrics (done count, pending count, until-where done, next pending).
 */
export function computeStageSummary(stagesInput?: StageLike[], fallbackStatus?: string): StageSummary {
  const rawStages =
    stagesInput && stagesInput.length > 0
      ? [...stagesInput].sort((a, b) => (a.order || 0) - (b.order || 0))
      : buildDefaultStagesForStatus(fallbackStatus);

  const totalStages = rawStages.length;
  const completedList = rawStages.filter((s) => s.status === 'completed');
  const submittedList = rawStages.filter((s) => s.status === 'submitted');
  const pendingList = rawStages.filter((s) => s.status !== 'completed');

  const completedStages = completedList.length;
  const submittedStages = submittedList.length;
  const pendingStages = pendingList.length;
  const lastCompletedStage =
    completedList.length > 0 ? completedList[completedList.length - 1].title : null;
  const nextPendingStage = pendingList.length > 0 ? pendingList[0].title : null;
  const pendingStageTitles = pendingList.map((s) => s.title);
  const percentage = totalStages > 0 ? Math.round((completedStages / totalStages) * 100) : 0;

  return {
    totalStages,
    completedStages,
    submittedStages,
    pendingStages,
    lastCompletedStage,
    nextPendingStage,
    pendingStageTitles,
    percentage,
  };
}

/**
 * Normalize a task document/plain object so `stages`, `stageSummary`, and `progress` stay consistent.
 */
export function enrichTaskWithStages<T extends Record<string, any>>(task: T): T & {
  stages: StageLike[];
  stageSummary: StageSummary;
  progress: number;
} {
  const hasStages = Array.isArray(task.stages) && task.stages.length > 0;
  const stages: StageLike[] = hasStages
    ? [...task.stages].sort((a, b) => (a.order || 0) - (b.order || 0))
    : buildDefaultStagesForStatus(task.status);

  const stageSummary = computeStageSummary(stages, task.status);

  let progress = stageSummary.percentage;
  if (!hasStages) {
    if (task.status === 'completed') progress = 100;
    else if (task.status === 'under_review') progress = 85;
    else if (task.status === 'blocked') progress = 20;
    else if (task.status === 'in_progress') {
      const est = task.estimatedHours || 8.5;
      const act = task.actualHours || 0;
      progress = Math.max(25, Math.min(95, Math.round((act / est) * 100)));
    } else {
      progress = 0;
    }
  }

  return {
    ...task,
    stages,
    stageSummary,
    progress,
  };
}

/**
 * Assigns the creating/assigning manager to the Final Review & Sign-off (or last) stage
 * when no stakeholder has been manually chosen for that stage yet.
 */
export function assignManagerSignoffStage(
  stages: StageLike[],
  managerId: any
): { assigned: boolean; stageTitle?: string } {
  if (!Array.isArray(stages) || stages.length === 0 || !managerId) {
    return { assigned: false };
  }

  const ordered = [...stages].sort((a, b) => (a.order || 0) - (b.order || 0));
  const target =
    ordered.find((s) => /review|sign-off|approval/i.test(s.title)) || ordered[ordered.length - 1];

  if (!target || target.assignee) {
    return { assigned: false };
  }

  target.assignee = managerId;
  if (!target.stakeholderRole || target.stakeholderRole === 'Stakeholder' || target.stakeholderRole === 'Contributor') {
    target.stakeholderRole = 'Manager Sign-off';
  }
  return { assigned: true, stageTitle: target.title };
}

/**
 * Assigns the assigning Team Lead to Stage 1 (Requirements & Scope / technical review)
 * when no stakeholder is assigned to Stage 1 yet.
 */
export function assignLeadReviewStage(
  stages: StageLike[],
  leadId: any
): { assigned: boolean; stageTitle?: string } {
  if (!Array.isArray(stages) || stages.length === 0 || !leadId) {
    return { assigned: false };
  }

  const ordered = [...stages].sort((a, b) => (a.order || 0) - (b.order || 0));
  const target =
    ordered.find((s) => /requirement|scope|architecture|design/i.test(s.title)) || ordered[0];

  if (!target || target.assignee) {
    return { assigned: false };
  }

  target.assignee = leadId;
  if (!target.stakeholderRole || target.stakeholderRole === 'Contributor') {
    target.stakeholderRole = 'Team Lead Review';
  }
  return { assigned: true, stageTitle: target.title };
}
