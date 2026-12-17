'use client';

import React from 'react';
import { Check, Clock } from 'lucide-react';
import { TaskStage } from '../../types';
import { UserAvatar } from '../ui/UserAvatar';

export const STAGE_PALETTE = [
  {
    name: 'Indigo',
    nodeBg: 'bg-indigo-600',
    ring: 'ring-indigo-100',
    line: 'bg-indigo-500',
    text: 'text-indigo-700',
    badgeBg: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  {
    name: 'Blue',
    nodeBg: 'bg-blue-600',
    ring: 'ring-blue-100',
    line: 'bg-blue-500',
    text: 'text-blue-700',
    badgeBg: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  {
    name: 'Teal',
    nodeBg: 'bg-teal-600',
    ring: 'ring-teal-100',
    line: 'bg-teal-500',
    text: 'text-teal-700',
    badgeBg: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  {
    name: 'Emerald',
    nodeBg: 'bg-emerald-600',
    ring: 'ring-emerald-100',
    line: 'bg-emerald-500',
    text: 'text-emerald-700',
    badgeBg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  {
    name: 'Violet',
    nodeBg: 'bg-violet-600',
    ring: 'ring-violet-100',
    line: 'bg-violet-500',
    text: 'text-violet-700',
    badgeBg: 'bg-violet-50 text-violet-800 border-violet-200',
  },
];

export function getStagePalette(index: number) {
  return STAGE_PALETTE[index % STAGE_PALETTE.length];
}

interface TaskStageStepperProps {
  stages: TaskStage[];
  variant?: 'full' | 'compact' | 'mini';
  updatingStageKey?: string | null;
  onStageClick?: (stage: TaskStage) => void;
}

export const TaskStageStepper: React.FC<TaskStageStepperProps> = ({
  stages,
  variant = 'full',
  updatingStageKey,
  onStageClick,
}) => {
  const ordered = [...(stages || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  if (ordered.length === 0) return null;

  const firstPendingIdx = ordered.findIndex((s) => s.status !== 'completed');

  if (variant === 'mini') {
    return (
      <div className="flex items-center w-full">
        {ordered.map((st, sIdx) => {
          const isDone = st.status === 'completed';
          const isSubmitted = st.status === 'submitted';
          const isNext = !isDone && !isSubmitted && sIdx === firstPendingIdx;
          const prevDone = sIdx > 0 && ordered[sIdx - 1]?.status === 'completed';
          const palette = getStagePalette(sIdx);
          const prevPalette = getStagePalette(Math.max(0, sIdx - 1));
          const ownerName = st.assignee?.firstName
            ? ` — ${st.assignee.firstName} (${st.stakeholderRole || 'Owner'})`
            : '';

          return (
            <div
              key={st._id || sIdx}
              title={`Stage ${st.order || sIdx + 1}: ${st.title} (${
                isDone ? 'Done ✓' : isSubmitted ? 'Awaiting Acceptance' : isNext ? 'Next Pending' : 'Locked'
              })${ownerName}`}
              className="flex-1 flex items-center"
            >
              <div
                className={`h-[2px] flex-1 ${
                  sIdx === 0 ? 'bg-transparent' : prevDone ? prevPalette.line : 'bg-slate-200'
                }`}
              />
              <span
                className={`flex items-center justify-center w-3.5 h-3.5 rounded-full shrink-0 ${
                  isDone
                    ? `${palette.nodeBg} text-white`
                    : isSubmitted
                    ? 'bg-blue-50 border-[1.5px] border-blue-600 text-blue-600'
                    : isNext
                    ? 'bg-amber-50 border-[1.5px] border-amber-500'
                    : 'bg-white border border-slate-300'
                }`}
              >
                {isDone ? (
                  <Check className="h-2 w-2 stroke-[3]" />
                ) : isSubmitted ? (
                  <Clock className="h-2 w-2" />
                ) : (
                  <span className={`w-1 h-1 rounded-full ${isNext ? 'bg-amber-500' : 'bg-slate-300'}`} />
                )}
              </span>
              <div
                className={`h-[2px] flex-1 ${
                  sIdx === ordered.length - 1 ? 'bg-transparent' : isDone ? palette.line : 'bg-slate-200'
                }`}
              />
            </div>
          );
        })}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className="flex items-start w-full">
        {ordered.map((st, sIdx) => {
          const isDone = st.status === 'completed';
          const isSubmitted = st.status === 'submitted';
          const isNext = !isDone && !isSubmitted && sIdx === firstPendingIdx;
          const prevDone = sIdx > 0 && ordered[sIdx - 1]?.status === 'completed';
          const palette = getStagePalette(sIdx);
          const prevPalette = getStagePalette(Math.max(0, sIdx - 1));
          const ownerFirst = st.assignee?.firstName || '';

          return (
            <div
              key={st._id || sIdx}
              title={`Stage ${st.order || sIdx + 1}: ${st.title} (${
                isDone ? 'Done ✓' : isSubmitted ? 'Awaiting Acceptance' : isNext ? 'Next Pending' : 'Pending'
              })${ownerFirst ? ` · Owner: ${st.assignee.firstName} ${st.assignee.lastName || ''}` : ''}`}
              className="flex-1 min-w-0 flex flex-col items-center"
            >
              <div className="flex items-center w-full">
                <div
                  className={`h-[2px] flex-1 ${
                    sIdx === 0 ? 'bg-transparent' : prevDone ? prevPalette.line : 'bg-slate-200'
                  }`}
                />
                <span
                  className={`flex items-center justify-center w-4 h-4 rounded-full shrink-0 ${
                    isDone
                      ? `${palette.nodeBg} text-white`
                      : isSubmitted
                      ? 'bg-blue-50 border-2 border-blue-600 text-blue-600'
                      : isNext
                      ? 'bg-amber-50 border-2 border-amber-500'
                      : 'bg-white border border-slate-300'
                  }`}
                >
                  {isDone ? (
                    <Check className="h-2.5 w-2.5 stroke-[3]" />
                  ) : isSubmitted ? (
                    <Clock className="h-2.5 w-2.5" />
                  ) : (
                    <span className={`w-1.5 h-1.5 rounded-full ${isNext ? 'bg-amber-500' : 'bg-slate-300'}`} />
                  )}
                </span>
                <div
                  className={`h-[2px] flex-1 ${
                    sIdx === ordered.length - 1 ? 'bg-transparent' : isDone ? palette.line : 'bg-slate-200'
                  }`}
                />
              </div>
              <span
                className={`mt-1 text-[9px] leading-tight truncate max-w-full px-0.5 ${
                  isDone
                    ? `font-semibold ${palette.text}`
                    : isSubmitted
                    ? 'font-semibold text-blue-700'
                    : isNext
                    ? 'font-semibold text-amber-700'
                    : 'text-slate-400'
                }`}
              >
                {st.title.split(' ')[0]}
              </span>
              {ownerFirst && (
                <span className="text-[8.5px] text-slate-400 truncate max-w-full px-0.5">
                  {ownerFirst}
                </span>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // Full Horizontal Stepper (Task Detail Page / Modal)
  return (
    <div className="w-full overflow-x-auto pt-1 pb-1">
      <div className="flex items-start w-full min-w-[480px]">
        {ordered.map((stage, idx) => {
          const isDone = stage.status === 'completed';
          const isSubmitted = stage.status === 'submitted';
          const isNextPending = !isDone && !isSubmitted && idx === firstPendingIdx;
          const prevDone = idx > 0 && ordered[idx - 1]?.status === 'completed';
          const palette = getStagePalette(idx);
          const prevPalette = getStagePalette(Math.max(0, idx - 1));
          const sKey = stage._id || String(stage.order);
          const isUpdating = updatingStageKey === sKey;
          const ownerFullName = stage.assignee?.firstName
            ? `${stage.assignee.firstName} ${stage.assignee.lastName || ''}`.trim()
            : '';

          return (
            <div key={sKey} className="flex-1 min-w-[116px] flex flex-col items-center relative">
              <div className="flex items-center w-full">
                <div
                  className={`h-[3px] flex-1 transition-colors ${
                    idx === 0 ? 'bg-transparent' : prevDone ? prevPalette.line : 'bg-slate-200'
                  }`}
                />

                <button
                  type="button"
                  disabled={isUpdating || !onStageClick}
                  onClick={() => onStageClick?.(stage)}
                  title={
                    isDone
                      ? `${stage.title} — Accepted & Done ✓`
                      : isSubmitted
                      ? `${stage.title} — Submitted, awaiting Lead/Manager acceptance`
                      : `${stage.title} — Pending`
                  }
                  className={`relative z-10 flex items-center justify-center w-8 h-8 rounded-full transition-all shrink-0 ${
                    onStageClick ? 'cursor-pointer disabled:opacity-60' : 'cursor-default'
                  } ${
                    isDone
                      ? `${palette.nodeBg} text-white ring-4 ${palette.ring} shadow-xs hover:opacity-90`
                      : isSubmitted
                      ? 'bg-blue-50 border-2 border-blue-600 text-blue-600 ring-4 ring-blue-100/70 hover:bg-blue-100/70'
                      : isNextPending
                      ? 'bg-amber-50 border-2 border-amber-500 ring-4 ring-amber-50/70 hover:bg-amber-100/70'
                      : 'bg-white border-2 border-slate-300 hover:border-slate-400'
                  }`}
                >
                  {isDone ? (
                    <Check className="h-4 w-4 stroke-[3]" />
                  ) : isSubmitted ? (
                    <Clock className="h-4 w-4" />
                  ) : isNextPending ? (
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-slate-300" />
                  )}
                </button>

                <div
                  className={`h-[3px] flex-1 transition-colors ${
                    idx === ordered.length - 1 ? 'bg-transparent' : isDone ? palette.line : 'bg-slate-200'
                  }`}
                />
              </div>

              <button
                type="button"
                disabled={isUpdating || !onStageClick}
                onClick={() => onStageClick?.(stage)}
                className={`mt-2 px-1.5 text-center ${onStageClick ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <span
                  className={`block text-[11px] font-semibold leading-tight line-clamp-2 ${
                    isDone
                      ? 'text-slate-900'
                      : isSubmitted
                      ? 'text-blue-900'
                      : isNextPending
                      ? 'text-amber-900'
                      : 'text-slate-500'
                  }`}
                >
                  {stage.title}
                </span>
                <span
                  className={`inline-flex items-center gap-0.5 text-[10px] font-bold mt-0.5 ${
                    isDone
                      ? palette.text
                      : isSubmitted
                      ? 'text-blue-700'
                      : isNextPending
                      ? 'text-amber-700'
                      : 'text-slate-400'
                  }`}
                >
                  {isDone ? (
                    <>
                      <Check className="h-2.5 w-2.5 stroke-[3]" /> Done
                    </>
                  ) : isSubmitted ? (
                    stage.submittedRole === 'lead' ? '• Pending Manager' : '• Awaiting Acceptance'
                  ) : isNextPending ? (
                    '• Active Stage'
                  ) : (
                    'Locked'
                  )}
                </span>
              </button>

              {/* Stage Stakeholder / Role Chip */}
              {(ownerFullName || stage.stakeholderRole) && (
                <div className="mt-1.5 flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 shadow-2xs max-w-[135px]">
                  {ownerFullName && (
                    <UserAvatar src={stage.assignee?.avatar} name={ownerFullName} size="xs" />
                  )}
                  <span className="text-[9.5px] font-medium text-slate-700 truncate">
                    {ownerFullName || stage.stakeholderRole}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
