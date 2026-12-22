'use client';

import React, { useEffect, useState } from 'react';
import { Check, Sliders, Clock, CalendarOff, Pause, Play } from 'lucide-react';
import { AnimatedNumber } from '../ui/AnimatedNumber';

interface AllocationScenario {
  id: string;
  taskKey: string;
  taskTitle: string;
  hours: number;
  requiredSkill: string;
  recommendedIndex: number;
  score: number;
  factorBreakdown: {
    skill: number;
    capacity: number;
    availability: number;
    priority: number;
  };
  deltas: number[]; // added utilization % per row
  reason: string;
}

const TEAM_MEMBERS = [
  { name: 'Monalisa Mahanta', role: 'Backend Architect', branch: 'BLR', baseUtil: [72, 76, 68, 70, 62, 66], baseTotal: 69, onLeaveDay: null },
  { name: 'Khushi Bhadana', role: 'Platform Lead', branch: 'BLR', baseUtil: [92, 95, 88, 90, 84, 86], baseTotal: 89, onLeaveDay: null },
  { name: 'Shraddha Bhardwaj', role: 'Frontend Systems', branch: 'BLR', baseUtil: [58, 62, 64, 52, 60, 56], baseTotal: 59, onLeaveDay: null },
  { name: 'Srinivas Rao', role: 'Cloud Reliability', branch: 'BLR', baseUtil: [66, 60, 0, 68, 64, 62], baseTotal: 64, onLeaveDay: 2 }, // Wed approved leave
];

const SCENARIOS: AllocationScenario[] = [
  {
    id: 'sso',
    taskKey: 'WS-204',
    taskTitle: 'Multi-tenant SSO & Audit Export',
    hours: 8,
    requiredSkill: 'TypeScript · OAuth2',
    recommendedIndex: 2,
    score: 94,
    factorBreakdown: { skill: 96, capacity: 92, availability: 100, priority: 88 },
    deltas: [0, 0, 18, 0],
    reason: 'Shraddha holds 41% weekly capacity headroom; Khushi is near threshold (90%).',
  },
  {
    id: 'ledger',
    taskKey: 'WS-211',
    taskTitle: 'Capacity Rollup Query Cache',
    hours: 6,
    requiredSkill: 'MongoDB · Indexing',
    recommendedIndex: 0,
    score: 91,
    factorBreakdown: { skill: 95, capacity: 86, availability: 100, priority: 85 },
    deltas: [14, 0, 0, 0],
    reason: 'Monalisa matches core schema proficiency with zero leave conflicts this sprint.',
  },
  {
    id: 'failover',
    taskKey: 'WS-219',
    taskTitle: 'Regional Failover Health Probes',
    hours: 6,
    requiredSkill: 'Kubernetes · SRE',
    recommendedIndex: 3,
    score: 88,
    factorBreakdown: { skill: 94, capacity: 89, availability: 75, priority: 90 },
    deltas: [0, 0, 0, 15],
    reason: 'Srinivas has Wed leave automatically deducted from available hours; Thu-Fri clear.',
  },
];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getCellTone(pct: number, isHighlighted: boolean) {
  if (pct === 0) return 'bg-slate-100 text-slate-400 border-slate-200/80';
  if (isHighlighted) {
    return 'bg-blue-600 text-white border-blue-700 shadow-xs';
  }
  if (pct >= 90) return 'bg-amber-50 text-amber-900 border-amber-200';
  if (pct >= 70) return 'bg-blue-50 text-blue-900 border-blue-200';
  return 'bg-emerald-50 text-emerald-900 border-emerald-200';
}

export const LiveCapacityPreview: React.FC = () => {
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [stepPhase, setStepPhase] = useState<'evaluating' | 'dispatched'>('dispatched');

  useEffect(() => {
    if (!isPlaying) return;

    const timer = setInterval(() => {
      setStepPhase('evaluating');
      setTimeout(() => {
        setScenarioIdx((prev) => (prev + 1) % SCENARIOS.length);
        setStepPhase('dispatched');
      }, 380);
    }, 3800);

    return () => clearInterval(timer);
  }, [isPlaying]);

  const activeScenario = SCENARIOS[scenarioIdx];

  const selectScenario = (index: number) => {
    setIsPlaying(false);
    setStepPhase('evaluating');
    setTimeout(() => {
      setScenarioIdx(index);
      setStepPhase('dispatched');
    }, 180);
  };

  return (
    <div className="mx-auto max-w-5xl rounded-xl border border-slate-200 bg-white shadow-[0_8px_28px_rgba(15,23,42,0.06)] overflow-hidden text-left ws-fade-rise ws-stagger-3">
      {/* Window Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/80">
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
            <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
          </div>
          <span className="text-xs font-medium text-slate-700 ml-1">
            WorkSphere Capacity & Smart Dispatch Simulation
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {SCENARIOS.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => selectScenario(idx)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                idx === scenarioIdx
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {s.taskKey}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="p-1.5 rounded border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors ml-1 cursor-pointer"
            title={isPlaying ? 'Pause simulation' : 'Play simulation'}
          >
            {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
        </div>
      </div>

      {/* Main Split Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Left: Weekly Team Capacity Matrix */}
        <div className="lg:col-span-7 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-slate-900">Weekly Capacity Matrix</span>
            <span className="text-[11px] text-slate-500 tabular-nums">Target threshold: 70–89%</span>
          </div>

          <div className="space-y-2">
            {/* Column Headers */}
            <div className="grid grid-cols-12 gap-1.5 px-2 text-[11px] font-medium text-slate-400">
              <div className="col-span-4">Team Member</div>
              {DAYS.map((d) => (
                <div key={d} className="col-span-1 text-center">
                  {d}
                </div>
              ))}
              <div className="col-span-2 text-right">Avg Load</div>
            </div>

            {TEAM_MEMBERS.map((member, mIdx) => {
              const delta = activeScenario.deltas[mIdx] || 0;
              const isMatched = activeScenario.recommendedIndex === mIdx;
              const totalUtil = member.baseTotal + delta;

              return (
                <div
                  key={member.name}
                  className={`grid grid-cols-12 gap-1.5 items-center p-2 rounded-lg border transition-all duration-300 ${
                    isMatched
                      ? 'border-blue-300 bg-blue-50/40'
                      : 'border-slate-100 bg-white'
                  }`}
                >
                  <div className="col-span-4 min-w-0 pr-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-medium text-slate-900 truncate">{member.name}</span>
                      {isMatched && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 shrink-0">
                          <Check className="h-2.5 w-2.5" /> Match
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 block truncate">
                      {member.role} &bull; {member.branch}
                    </span>
                  </div>

                  {member.baseUtil.map((val, dIdx) => {
                    const isLeave = member.onLeaveDay === dIdx;
                    const cellDelta = isMatched && !isLeave && dIdx >= 2 ? Math.round(delta * 0.9) : 0;
                    const cellPct = isLeave ? 0 : Math.min(98, val + cellDelta);
                    const highlightCell = isMatched && cellDelta > 0;

                    return (
                      <div key={dIdx} className="col-span-1">
                        <div
                          className={`h-7 rounded border flex items-center justify-center text-[10px] font-medium tabular-nums transition-all duration-500 ${getCellTone(
                            cellPct,
                            highlightCell
                          )}`}
                          title={isLeave ? 'Approved Leave (0h scheduled)' : `${cellPct}% allocated`}
                        >
                          {isLeave ? <CalendarOff className="h-3 w-3 text-slate-400" /> : `${cellPct}%`}
                        </div>
                      </div>
                    );
                  })}

                  <div className="col-span-2 text-right pl-1">
                    <div className="text-xs font-semibold text-slate-900 tabular-nums">
                      <AnimatedNumber value={totalUtil} suffix="%" duration={380} />
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          totalUtil >= 90
                            ? 'bg-amber-500'
                            : isMatched
                            ? 'bg-blue-600'
                            : 'bg-slate-600'
                        }`}
                        style={{
                          width: `${Math.min(100, totalUtil)}%`,
                          transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Incoming Task & 4-Factor Decision Explainability */}
        <div className="lg:col-span-5 p-4 sm:p-5 bg-slate-50/40 flex flex-col justify-between">
          <div
            className={`space-y-4 transition-opacity duration-200 ${
              stepPhase === 'evaluating' ? 'opacity-60' : 'opacity-100'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <Sliders className="h-3.5 w-3.5 text-slate-700" />
                  <span>Active Assignment Candidate</span>
                </div>
                <h4 className="text-sm font-semibold text-slate-900 mt-1">
                  {activeScenario.taskKey}: {activeScenario.taskTitle}
                </h4>
                <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {activeScenario.hours}h est
                  </span>
                  <span>{activeScenario.requiredSkill}</span>
                </div>
              </div>
              <div className="text-right shrink-0 px-2.5 py-1.5 rounded-md bg-white border border-slate-200">
                <span className="text-[10px] text-slate-500 block">Composite</span>
                <span className="text-base font-semibold text-slate-900 tabular-nums">
                  <AnimatedNumber value={activeScenario.score} suffix="/100" duration={360} />
                </span>
              </div>
            </div>

            {/* 4-Factor Animated Bars */}
            <div className="space-y-2.5 pt-1">
              {[
                { label: 'Skill Match (40%)', val: activeScenario.factorBreakdown.skill },
                { label: 'Available Capacity (35%)', val: activeScenario.factorBreakdown.capacity },
                { label: 'Schedule Availability (15%)', val: activeScenario.factorBreakdown.availability },
                { label: 'Priority Suitability (10%)', val: activeScenario.factorBreakdown.priority },
              ].map((factor) => (
                <div key={factor.label} className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-600">{factor.label}</span>
                    <span className="font-medium text-slate-900 tabular-nums">{factor.val}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-slate-900 rounded-full transition-all duration-500"
                      style={{
                        width: `${factor.val}%`,
                        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-200/80 text-[11px] text-slate-600 leading-relaxed">
            <span className="font-medium text-slate-900">Explainability log: </span>
            {activeScenario.reason}
          </div>
        </div>
      </div>
    </div>
  );
};
