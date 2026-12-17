'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  UserCheck,
  Award,
  Users,
  ArrowLeftRight,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { SmartRecommendation, Task } from '../../types';
import { Button } from '../ui/button';
import { UserAvatar } from '../ui/UserAvatar';
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../ui/dialog';

interface SmartAssignModalProps {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAssignmentSuccess: (updatedTask: any) => void;
}

interface TeamOption {
  _id: string;
  name: string;
  departmentName?: string;
}

interface ManagerTeamOption {
  _id: string;
  name: string;
  title: string;
  departmentName?: string;
  specializationLabel: string;
  memberCount: number;
}

export const SmartAssignModal: React.FC<SmartAssignModalProps> = ({
  task,
  open,
  onOpenChange,
  onAssignmentSuccess,
}) => {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'admin';
  const isLead = user?.role === 'lead';

  const [scope, setScope] = useState<'my_team' | 'other_team'>('my_team');
  const [targetTeamId, setTargetTeamId] = useState<string>('');
  const [targetManagerId, setTargetManagerId] = useState<string>('');
  const [myTeams, setMyTeams] = useState<TeamOption[]>([]);
  const [otherTeams, setOtherTeams] = useState<TeamOption[]>([]);
  const [managerTeams, setManagerTeams] = useState<ManagerTeamOption[]>([]);
  const [recommendations, setRecommendations] = useState<SmartRecommendation[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] = useState<SmartRecommendation | null>(null);
  const [overrideReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const requestIdRef = React.useRef(0);

  const normalizeRequiredSkills = (skills: any[] = []) =>
    skills
      .map((rs: any) => ({
        skillId:
          typeof rs?.skillId === 'object'
            ? rs.skillId?._id || rs.skillId?.id || ''
            : String(rs?.skillId || ''),
        minProficiency: Number(rs?.minProficiency) || 3,
      }))
      .filter((rs) => rs.skillId.length > 0);

  const fetchRecommendations = async (
    nextScope: 'my_team' | 'other_team' = scope,
    nextTargetTeamId: string = targetTeamId,
    nextTargetManagerId: string = targetManagerId
  ) => {
    if (!task) return;
    const effectiveScope: 'my_team' | 'other_team' = isLead ? 'my_team' : nextScope;
    if (isLead && scope !== 'my_team') setScope('my_team');
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setErrorMessage(null);
    setRecommendations([]);
    setSelectedCandidate(null);
    try {
      const deptId =
        typeof task.department === 'object' ? task.department?._id : task.department;
      const tId = typeof task.team === 'object' ? task.team?._id : task.team;

      const res: any = await api.post('/assignments/recommend', {
        taskId: task._id,
        taskTitle: task.title,
        departmentId: deptId || undefined,
        teamId: tId || undefined,
        scope: effectiveScope,
        targetTeamId: effectiveScope === 'other_team' && nextTargetTeamId ? nextTargetTeamId : undefined,
        targetManagerId: nextTargetManagerId || undefined,
        requiredSkills: normalizeRequiredSkills(task.requiredSkills || []),
        priority: task.priority || 'medium',
        estimatedHours: Number(task.estimatedHours) || 8,
        startDate: task.startDate,
        dueDate: task.dueDate,
      });

      if (reqId !== requestIdRef.current) return;

      if (res.success) {
        const list = res.data || [];
        setRecommendations(list);
        setSelectedCandidate(list.length > 0 ? list[0] : null);
        if (Array.isArray(res.myTeams)) setMyTeams(res.myTeams);
        if (Array.isArray(res.otherTeams)) setOtherTeams(res.otherTeams);
        if (Array.isArray(res.managerTeams)) setManagerTeams(res.managerTeams);
        if (res.selectedManagerId && !nextTargetManagerId) {
          setTargetManagerId(res.selectedManagerId);
        }
      } else {
        setErrorMessage(res.message || 'Unable to load candidate recommendations.');
      }
    } catch (err: any) {
      if (reqId !== requestIdRef.current) return;
      console.error('Error fetching recommendations', err);
      setErrorMessage(err?.message || 'Unable to evaluate team candidates right now.');
    } finally {
      if (reqId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  React.useEffect(() => {
    if (open && task) {
      setScope('my_team');
      setTargetTeamId('');
      setTargetManagerId('');
      fetchRecommendations('my_team', '', '');
    }
  }, [open, task]);

  const handleScopeChange = (nextScope: 'my_team' | 'other_team') => {
    setScope(nextScope);
    const nextTeam = nextScope === 'other_team' ? targetTeamId : '';
    const nextMgr =
      nextScope === 'other_team' && !isAdmin ? '' : targetManagerId;
    if (nextScope === 'my_team') setTargetTeamId('');
    fetchRecommendations(nextScope, nextTeam, nextMgr);
  };

  const handleManagerTeamChange = (nextManagerId: string) => {
    setTargetManagerId(nextManagerId);
    fetchRecommendations('my_team', '', nextManagerId);
  };

  const handleTargetTeamChange = (nextTeamId: string) => {
    setTargetTeamId(nextTeamId);
    fetchRecommendations('other_team', nextTeamId, targetManagerId);
  };

  const handleConfirmAssignment = async (candidate: SmartRecommendation, isOverride = false) => {
    if (!task) return;
    setIsSubmitting(true);
    try {
      const res: any = await api.post('/assignments/confirm', {
        taskId: task._id,
        assigneeId: candidate.employeeId,
        wasSmartRecommended: !isOverride,
        recommendationScore: candidate.scores.compositeScore,
        recommendationExplanation: candidate.explanation,
        reason: isOverride
          ? overrideReason || 'Manual manager selection'
          : scope === 'other_team'
          ? `Accepted best cross-team recommendation (${candidate.managerName ? `${candidate.managerName}'s Team` : candidate.teamName || 'Other Team'})`
          : 'Accepted top team recommendation',
      });

      if (res.success) {
        onAssignmentSuccess(res.data);
        onOpenChange(false);
      }
    } catch (err) {
      console.error('Failed to confirm assignment', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeAdminManager = managerTeams.find((m) => m._id === targetManagerId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogHeader>
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
            <UserCheck className="h-4 w-4" />
          </div>
          <div>
            <DialogTitle>Recommended Task Assignment</DialogTitle>
            <DialogDescription>
              Task: <span className="font-medium text-slate-800">{task?.title}</span> ({task?.key}) &bull; {task?.estimatedHours} estimated hrs
            </DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="py-4 space-y-4">
        {task?.description && (
          <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">Description: </span>
            {task.description}
          </div>
        )}

        {/* Scope Selector: My Team / Manager Team Employees vs Another Team */}
        <div className="flex flex-col gap-2.5 p-2.5 rounded-lg border border-slate-200 bg-slate-50/70">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className={`grid ${isLead ? 'grid-cols-1' : 'grid-cols-2'} gap-1 p-0.5 rounded-md bg-white border border-slate-200 text-xs flex-1`}>
              <button
                type="button"
                onClick={() => handleScopeChange('my_team')}
                className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded font-medium transition-colors cursor-pointer ${
                  scope === 'my_team'
                    ? 'bg-[#17243A] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>
                  {isAdmin
                    ? 'Manager Team Employees'
                    : isLead
                    ? 'My Team Only (Execution Scope)'
                    : 'My Team (Top Candidates)'}
                </span>
              </button>
              {!isLead && (
                <button
                  type="button"
                  onClick={() => handleScopeChange('other_team')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded font-medium transition-colors cursor-pointer ${
                    scope === 'other_team'
                      ? 'bg-[#2563EB] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  <span>Another Team (Best Candidate)</span>
                </button>
              )}
            </div>

            {isAdmin && scope === 'my_team' && managerTeams.length > 0 && (
              <select
                value={targetManagerId}
                onChange={(e) => handleManagerTeamChange(e.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                aria-label="Select manager team"
              >
                {managerTeams.map((mgr) => (
                  <option key={mgr._id} value={mgr._id}>
                    {mgr.name} — {mgr.title} ({mgr.memberCount})
                  </option>
                ))}
              </select>
            )}

            {scope === 'other_team' && otherTeams.length > 0 && (
              <select
                value={targetTeamId}
                onChange={(e) => handleTargetTeamChange(e.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 font-medium focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
                aria-label="Select external team"
              >
                <option value="">Best Across Other Teams</option>
                {otherTeams.map((team) => (
                  <option key={team._id} value={team._id}>
                    {team.name}
                    {team.departmentName ? ` (${team.departmentName})` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {scope === 'my_team' && isAdmin && activeAdminManager && (
          <p className="text-[11px] text-slate-500">
            Showing role-matched employees under Manager{' '}
            <span className="font-semibold text-slate-800">
              {activeAdminManager.name} ({activeAdminManager.title})
            </span>{' '}
            &bull; {activeAdminManager.specializationLabel}
          </p>
        )}

        {scope === 'my_team' && !isAdmin && myTeams.length > 0 && (
          <p className="text-[11px] text-slate-500">
            Showing top candidates from your team:{' '}
            <span className="font-semibold text-slate-800">
              {myTeams.map((t) => t.name).join(', ')}
            </span>
          </p>
        )}

        {scope === 'other_team' && isAdmin && activeAdminManager && !targetTeamId && (
          <p className="text-[11px] text-slate-500">
            Excluding{' '}
            <span className="font-semibold text-slate-800">
              {activeAdminManager.name}&apos;s team
            </span>{' '}
            &mdash; showing top available candidates across other teams
          </p>
        )}

        {isLoading ? (
          <div className="flex flex-col items-center justify-center p-8 gap-3">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-secondary border-t-transparent" />
            <p className="text-xs text-slate-500 font-medium">
              Evaluating candidate skill proficiencies, capacity headroom, and calendar availability...
            </p>
          </div>
        ) : errorMessage ? (
          <div className="p-6 text-center rounded-lg border border-red-200 bg-red-50/70 text-red-700">
            <AlertTriangle className="h-7 w-7 mx-auto text-red-500 mb-2" />
            <p className="text-sm font-semibold">{errorMessage}</p>
            <p className="text-xs text-red-600/80 mt-1">
              Retry loading candidates or switch scope above.
            </p>
          </div>
        ) : recommendations.length === 0 ? (
          <div className="p-8 text-center text-slate-500">
            <AlertTriangle className="h-8 w-8 mx-auto text-amber-500 mb-2" />
            <p className="text-sm font-semibold">
              {scope === 'my_team'
                ? isAdmin && activeAdminManager
                  ? `No employees matching "${activeAdminManager.title}" found in ${activeAdminManager.name}'s team.`
                  : 'No role-matched employees in your team have available capacity.'
                : 'No cross-team candidate available with adequate capacity.'}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              {scope === 'my_team'
                ? 'Switch to "Another Team (Best Candidate)" above or select another Manager Team.'
                : 'Select another team or consider extending the task deadline.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs font-medium text-slate-500">
              {scope === 'other_team'
                ? 'Best Recommended Cross-Team Candidates'
                : isAdmin
                ? 'Top Role-Matched Candidates in Selected Manager Team'
                : 'Top Ranked Candidates In Your Team'}
            </p>

            <div className="space-y-2">
              {recommendations.map((cand) => {
                const isSelected = selectedCandidate?.employeeId === cand.employeeId;
                const isRankOne = cand.rank === 1;

                return (
                  <div
                    key={cand.employeeId}
                    onClick={() => setSelectedCandidate(cand)}
                    className={`cursor-pointer rounded-lg border p-3.5 transition-colors ${
                      isSelected
                        ? 'border-slate-800 bg-slate-50/80 ring-1 ring-slate-800'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <UserAvatar src={cand.avatar} name={cand.employeeName} size="md" />
                          <span
                            className={`absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-medium text-white ${
                              isRankOne ? 'bg-slate-900' : 'bg-slate-500'
                            }`}
                          >
                            #{cand.rank}
                          </span>
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-medium text-xs text-slate-900">{cand.employeeName}</h4>
                            {cand.managerName && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                Mgr: {cand.managerName}
                              </span>
                            )}
                            {cand.teamName && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-50 text-[#2563EB] border border-blue-200">
                                {cand.teamName}
                              </span>
                            )}
                            {isRankOne && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                {scope === 'other_team' ? 'Best Cross-Team Match' : 'Top Match'}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">{cand.title}</p>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="flex items-center gap-1 justify-end">
                          <Award className="h-4 w-4 text-[#2563EB]" />
                          <span className="text-lg font-semibold tabular-nums text-[#172033]">
                            {cand.scores.compositeScore}
                          </span>
                          <span className="text-xs text-[#94A3B8]">/100</span>
                        </div>
                        <span className="text-[10px] text-slate-400">Composite Score</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 mt-3 p-2 bg-slate-50 rounded-lg text-center text-[11px]">
                      <div>
                        <span className="text-slate-400 block">Skill (40%)</span>
                        <span className="font-bold text-slate-800">{cand.scores.skillMatchScore}%</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Cap (35%)</span>
                        <span className="font-bold text-emerald-700">{cand.scores.capacityScore}%</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Avail (15%)</span>
                        <span className="font-bold text-blue-700">{cand.scores.availabilityScore}%</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Post-Util</span>
                        <span className={`font-bold ${cand.postAssignmentUtilization > 100 ? 'text-danger' : 'text-slate-800'}`}>
                          {cand.postAssignmentUtilization}%
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 p-2.5 rounded bg-slate-50/70 text-xs text-slate-600 leading-relaxed border-l-2 border-secondary">
                      <span className="font-semibold text-slate-900">Reasoning: </span>
                      {cand.explanation}
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant={isRankOne ? 'success' : 'outline'}
                        isLoading={isSubmitting && isSelected}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleConfirmAssignment(cand, !isRankOne);
                        }}
                      >
                        <UserCheck className="h-4 w-4 mr-1.5" />
                        {isRankOne
                          ? scope === 'other_team'
                            ? 'Assign Best Cross-Team Candidate'
                            : 'Accept Top Recommendation'
                          : 'Assign This Candidate (Override)'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <DialogFooter>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
      </DialogFooter>
    </Dialog>
  );
};
