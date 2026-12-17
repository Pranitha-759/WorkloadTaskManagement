import { describe, it, expect } from 'vitest';
import {
  buildDefaultStagesForStatus,
  computeStageSummary,
  enrichTaskWithStages,
} from '../src/utils/taskStages.js';

describe('Task Stage Tracking Engine', () => {
  it('computes exact done count, pending count, completed-until stage, and next pending stage', () => {
    const stages = [
      { title: 'Requirements & Scope', order: 1, status: 'completed' as const },
      { title: 'Core Implementation', order: 2, status: 'completed' as const },
      { title: 'Testing & QA Verification', order: 3, status: 'pending' as const },
      { title: 'Final Review & Sign-off', order: 4, status: 'pending' as const },
    ];

    const summary = computeStageSummary(stages);
    expect(summary.totalStages).toBe(4);
    expect(summary.completedStages).toBe(2);
    expect(summary.pendingStages).toBe(2);
    expect(summary.lastCompletedStage).toBe('Core Implementation');
    expect(summary.nextPendingStage).toBe('Testing & QA Verification');
    expect(summary.pendingStageTitles).toEqual([
      'Testing & QA Verification',
      'Final Review & Sign-off',
    ]);
    expect(summary.percentage).toBe(50);
  });

  it('derives progress percentage directly from completed stages on a task', () => {
    const enriched = enrichTaskWithStages({
      title: 'Deploy OTP Flow',
      status: 'in_progress',
      estimatedHours: 8.5,
      actualHours: 0,
      stages: [
        { title: 'API Schema', order: 1, status: 'completed' },
        { title: 'SMTP Template', order: 2, status: 'completed' },
        { title: 'Unit Tests', order: 3, status: 'completed' },
        { title: 'Production Deploy', order: 4, status: 'pending' },
      ],
    });

    expect(enriched.progress).toBe(75);
    expect(enriched.stageSummary.completedStages).toBe(3);
    expect(enriched.stageSummary.pendingStages).toBe(1);
    expect(enriched.stageSummary.lastCompletedStage).toBe('Unit Tests');
    expect(enriched.stageSummary.nextPendingStage).toBe('Production Deploy');
  });

  it('builds sensible default stages aligned with initial status', () => {
    const completed = buildDefaultStagesForStatus('completed');
    expect(completed).toHaveLength(4);
    expect(completed.every((s) => s.status === 'completed')).toBe(true);

    const todo = buildDefaultStagesForStatus('todo');
    expect(todo).toHaveLength(4);
    expect(todo.every((s) => s.status === 'pending')).toBe(true);
  });
});
