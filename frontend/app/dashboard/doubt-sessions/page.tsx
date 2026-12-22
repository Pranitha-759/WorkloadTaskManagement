'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  HelpCircle,
  Search,
  Star,
  Users,
  Video,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { api } from '../../../services/api';
import { useAuthStore } from '../../../store/useAuthStore';
import { Button } from '../../../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Input } from '../../../components/ui/input';
import { UserAvatar } from '../../../components/ui/UserAvatar';
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog';

interface MentorCardData {
  _id: string;
  fullName: string;
  email: string;
  role: string;
  title: string;
  avatar?: string;
  departmentName: string;
  centreName: string;
  isAvailableNow: boolean;
  isAvailableForDoubts: boolean;
  availabilityStatus: string;
  freeHours: number;
  availableCapacityHours: number;
  plannedTaskHours: number;
  dailyUtilization: number;
  openSlots: string[];
  bookedSlots: string[];
  skills: { skillId: string; name: string; category: string; proficiency: number }[];
  ratingStats: {
    avgRating: number;
    completedSessions: number;
    recognitionPoints: number;
    recognitionBadge: string;
  };
}

export default function DoubtSessionsPage() {
  const { user, setUser } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'mentors' | 'sessions' | 'leaderboard'>('mentors');

  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [search, setSearch] = useState('');
  const [skillFilter, setSkillFilter] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);

  const [mentors, setMentors] = useState<MentorCardData[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [skills, setSkills] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [myAvailability, setMyAvailability] = useState<boolean>(
    (user as any)?.isAvailableForDoubts !== false
  );
  const [togglingAvailability, setTogglingAvailability] = useState(false);

  // Booking Dialog State
  const [bookingMentor, setBookingMentor] = useState<MentorCardData | null>(null);
  const [topic, setTopic] = useState('');
  const [doubtDescription, setDoubtDescription] = useState('');
  const [selectedSkillId, setSelectedSkillId] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [meetingMode, setMeetingMode] = useState<'online' | 'in_person'>('online');
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [isBooking, setIsBooking] = useState(false);

  // 5-Star Rating Dialog State
  const [ratingSession, setRatingSession] = useState<any | null>(null);
  const [starRating, setStarRating] = useState<number>(5);
  const [feedback, setFeedback] = useState('');
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);

  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [updatingSessionId, setUpdatingSessionId] = useState<string | null>(null);

  const loadMentors = async (forceFresh = false) => {
    setIsLoading(true);
    try {
      const q = new URLSearchParams();
      if (selectedDate) q.set('date', selectedDate);
      if (skillFilter) q.set('skillId', skillFilter);
      if (search.trim()) q.set('search', search.trim());
      if (availableOnly) q.set('availableOnly', 'true');

      const opts = forceFresh ? { noCache: true } : { swr: true, ttlMs: 45000 };
      const mRes: any = await api.get(`/doubt-sessions/mentors?${q.toString()}`, opts);
      if (mRes?.success && mRes.data) setMentors(mRes.data.mentors || []);
    } catch (err) {
      console.error('Failed to load doubt mentors:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadWorkspaceMeta = async (forceFresh = false) => {
    const opts = forceFresh ? { noCache: true } : { swr: true, ttlMs: 60000 };
    const [sRes, lRes, skRes, tRes]: any = await Promise.all([
      api.get('/doubt-sessions', opts).catch(() => ({ success: false, data: [] })),
      api.get('/doubt-sessions/leaderboard', opts).catch(() => ({ success: false, data: [] })),
      api.get('/skills', { swr: true, ttlMs: 120000 }).catch(() => ({ success: false, data: [] })),
      api.get('/tasks', { swr: true, ttlMs: 60000 }).catch(() => ({ success: false, data: [] })),
    ]);

    if (sRes?.success) setSessions(sRes.data || []);
    if (lRes?.success) setLeaderboard(lRes.data || []);
    if (skRes?.success) setSkills(skRes.data || []);
    if (tRes?.success) setTasks(tRes.data || []);
  };

  const loadAllData = async (forceFresh = false) => {
    await Promise.all([loadMentors(forceFresh), loadWorkspaceMeta(forceFresh)]);
  };

  useEffect(() => {
    loadWorkspaceMeta(false);
  }, []);

  useEffect(() => {
    loadMentors(false);
  }, [selectedDate, skillFilter, availableOnly]);

  const displayedMentors = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return mentors;
    return mentors.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.title.toLowerCase().includes(q) ||
        m.departmentName.toLowerCase().includes(q) ||
        m.skills.some((s) => s.name.toLowerCase().includes(q))
    );
  }, [mentors, search]);

  const handleToggleMyAvailability = async () => {
    if (user?.role === 'visitor') return;
    setTogglingAvailability(true);
    try {
      const nextVal = !myAvailability;
      const res: any = await api.patch('/doubt-sessions/availability', {
        isAvailableForDoubts: nextVal,
      });
      if (res?.success) {
        setMyAvailability(nextVal);
        if (user) {
          setUser({ ...(user as any), isAvailableForDoubts: nextVal });
        }
        setActionMsg(
          nextVal
            ? 'You are now shown as Available to help team members clear doubts.'
            : 'Your doubt-session mentoring availability is paused.'
        );
      }
    } catch (err: any) {
      setActionMsg(err?.message || 'Unable to update availability.');
    } finally {
      setTogglingAvailability(false);
    }
  };

  const openBookDialog = (mentor: MentorCardData) => {
    setBookingMentor(mentor);
    setSelectedSlot(mentor.openSlots[0] || '');
    setSelectedSkillId(skillFilter || mentor.skills[0]?.skillId || '');
    setTopic('');
    setDoubtDescription('');
    setSelectedTaskId('');
    setDurationMinutes(30);
    setMeetingMode('online');
    setBookingError(null);
  };

  const handleBookSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingMentor) return;
    if (!selectedSlot) {
      setBookingError('Please select an open time slot.');
      return;
    }

    setIsBooking(true);
    setBookingError(null);
    try {
      const res: any = await api.post('/doubt-sessions', {
        mentorId: bookingMentor._id,
        skillId: selectedSkillId || undefined,
        taskId: selectedTaskId || undefined,
        topic: topic.trim(),
        doubtDescription: doubtDescription.trim(),
        scheduledDate: selectedDate,
        timeSlot: selectedSlot,
        durationMinutes: Number(durationMinutes),
        meetingMode,
      });

      if (res?.success) {
        setBookingMentor(null);
        setActionMsg(`Doubt session booked with ${bookingMentor.fullName} at ${selectedSlot}.`);
        setActiveTab('sessions');
        await loadAllData(true);
      } else {
        setBookingError(res?.message || 'Unable to book doubt session.');
      }
    } catch (err: any) {
      setBookingError(err?.message || 'Booking failed.');
    } finally {
      setIsBooking(false);
    }
  };

  const handleStatusUpdate = async (
    sessionId: string,
    status: 'confirmed' | 'completed' | 'cancelled'
  ) => {
    setUpdatingSessionId(sessionId);
    try {
      const res: any = await api.patch(`/doubt-sessions/${sessionId}/status`, { status });
      if (res?.success) {
        setActionMsg(`Session marked ${status}.`);
        await loadAllData(true);
      }
    } catch (err: any) {
      setActionMsg(err?.message || 'Failed to update session status.');
    } finally {
      setUpdatingSessionId(null);
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ratingSession) return;
    setIsSubmittingRating(true);
    setRatingError(null);
    try {
      const res: any = await api.post(`/doubt-sessions/${ratingSession._id}/rate`, {
        rating: starRating,
        feedback: feedback.trim() || undefined,
      });
      if (res?.success) {
        setRatingSession(null);
        setFeedback('');
        setActionMsg(
          `Rating (${starRating}/5 ★) recorded! Mentor rating and recognition updated.`
        );
        await loadAllData(true);
      } else {
        setRatingError(res?.message || 'Could not submit rating.');
      }
    } catch (err: any) {
      setRatingError(err?.message || 'Failed to record rating.');
    } finally {
      setIsSubmittingRating(false);
    }
  };

  const availableMentorsCount = mentors.filter((m) => m.isAvailableNow).length;
  const completedCount = sessions.filter((s) => s.status === 'completed').length;
  const awaitingRatingCount = sessions.filter(
    (s) =>
      s.status === 'completed' &&
      typeof s.rating !== 'number' &&
      (s.requesterId?._id === user?._id || user?.role === 'admin')
  ).length;
  const topMentor = leaderboard[0];

  const getAvailabilityBadgeClass = (status: string) => {
    if (status === 'Available') return 'bg-emerald-50 text-[#16A34A] border-emerald-200';
    if (status === 'Limited Availability') return 'bg-amber-50 text-[#D97706] border-amber-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">
            Doubt Sessions &amp; Mentor Recognition
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            Book live 1:1 doubt-clearing sessions with available skilled specialists or leads, and recognize mentors with star ratings after completion.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs">
            <Calendar className="h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-xs font-medium text-[#172033] focus:outline-none cursor-pointer"
              aria-label="Session date"
            />
          </div>

          {user?.role !== 'visitor' && (
            <button
              type="button"
              disabled={togglingAvailability}
              onClick={handleToggleMyAvailability}
              className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                myAvailability
                  ? 'bg-emerald-50 text-[#16A34A] border-emerald-200 hover:bg-emerald-100/70'
                  : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/70'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  myAvailability ? 'bg-[#16A34A]' : 'bg-slate-400'
                }`}
              />
              <span>
                {myAvailability ? 'Available to Clear Doubts' : 'Mentoring Paused'}
              </span>
            </button>
          )}
        </div>
      </div>

      {actionMsg && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-[#172033]">
          <span>{actionMsg}</span>
          <button
            type="button"
            onClick={() => setActionMsg(null)}
            className="text-[#2563EB] font-medium hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4 border-[#E2E8F0] bg-white">
          <p className="text-[11px] font-medium text-[#64748B]">Mentors Available ({selectedDate})</p>
          <p className="text-2xl font-semibold text-[#172033] mt-1 tabular-nums">
            {availableMentorsCount}
            <span className="text-xs font-normal text-[#94A3B8] ml-1">/ {mentors.length}</span>
          </p>
        </Card>
        <Card className="p-4 border-[#E2E8F0] bg-white">
          <p className="text-[11px] font-medium text-[#64748B]">Completed Sessions</p>
          <p className="text-2xl font-semibold text-[#16A34A] mt-1 tabular-nums">{completedCount}</p>
        </Card>
        <Card className="p-4 border-[#E2E8F0] bg-white">
          <p className="text-[11px] font-medium text-[#64748B]">Awaiting Your Rating</p>
          <p className="text-2xl font-semibold text-[#D97706] mt-1 tabular-nums">
            {awaitingRatingCount}
          </p>
        </Card>
        <Card className="p-4 border-[#E2E8F0] bg-white">
          <p className="text-[11px] font-medium text-[#64748B]">Top Recognized Mentor</p>
          <p className="text-sm font-semibold text-[#172033] mt-1.5 truncate">
            {topMentor?.completedSessions > 0
              ? `${topMentor.fullName} (${topMentor.avgRating > 0 ? `${topMentor.avgRating} ★` : `${topMentor.completedSessions} sessions`})`
              : 'Be the first to recognize!'}
          </p>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E2E8F0]">
        <button
          type="button"
          onClick={() => setActiveTab('mentors')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'mentors'
              ? 'border-[#2563EB] text-[#2563EB]'
              : 'border-transparent text-[#64748B] hover:text-[#172033]'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Book a Skilled Mentor ({displayedMentors.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sessions')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'sessions'
              ? 'border-[#2563EB] text-[#2563EB]'
              : 'border-transparent text-[#64748B] hover:text-[#172033]'
          }`}
        >
          <HelpCircle className="h-3.5 w-3.5" />
          <span>Sessions &amp; Ratings ({sessions.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('leaderboard')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
            activeTab === 'leaderboard'
              ? 'border-[#2563EB] text-[#2563EB]'
              : 'border-transparent text-[#64748B] hover:text-[#172033]'
          }`}
        >
          <Award className="h-3.5 w-3.5" />
          <span>Mentor Recognition Leaderboard</span>
        </button>
      </div>

      {isLoading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#17243A] border-t-transparent" />
        </div>
      ) : activeTab === 'mentors' ? (
        <div className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 rounded-lg border border-[#E2E8F0] bg-white">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search mentor, Power BI, AI, React..."
                  className="pl-8 h-9 text-xs"
                />
              </div>

              <select
                value={skillFilter}
                onChange={(e) => setSkillFilter(e.target.value)}
                className="h-9 rounded-md border border-[#E2E8F0] bg-white px-3 text-xs text-[#172033] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
              >
                <option value="">All Skills &amp; Domains</option>
                {skills.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.category})
                  </option>
                ))}
              </select>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#172033] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#E2E8F0] text-[#2563EB]"
              />
              <span>Show Available Mentors Only</span>
            </label>
          </div>

          {displayedMentors.length === 0 ? (
            <Card className="p-10 text-center border-[#E2E8F0]">
              <p className="text-sm font-semibold text-[#172033]">
                No mentors match the current availability or skill filter.
              </p>
              <p className="text-xs text-[#64748B] mt-1">
                Try clearing the skill filter, choosing another date, or toggling &ldquo;Show Available Mentors Only&rdquo;.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {displayedMentors.map((mentor) => (
                <Card
                  key={mentor._id}
                  className="p-4 border-[#E2E8F0] bg-white flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar src={mentor.avatar} name={mentor.fullName} size="md" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h3 className="text-sm font-semibold text-[#172033] truncate">
                              {mentor.fullName}
                            </h3>
                            <Badge variant="outline" className="text-[10px] capitalize">
                              {mentor.role}
                            </Badge>
                          </div>
                          <p className="text-[11px] text-[#64748B] truncate">
                            {mentor.title} &bull; {mentor.departmentName}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${getAvailabilityBadgeClass(
                          mentor.availabilityStatus
                        )}`}
                      >
                        {mentor.availabilityStatus}
                      </span>
                    </div>

                    {/* Live Capacity & Star Rating Summary */}
                    <div className="grid grid-cols-3 gap-2 rounded-md border border-[#E2E8F0] bg-[#F5F7FA] p-2.5 text-center">
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Free Today</span>
                        <span className="text-xs font-semibold text-[#172033] tabular-nums">
                          {mentor.freeHours}h
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Rating</span>
                        <span className="text-xs font-semibold text-[#2563EB] tabular-nums inline-flex items-center justify-center gap-0.5">
                          {mentor.ratingStats.avgRating > 0 ? (
                            <>
                              <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
                              <span>{mentor.ratingStats.avgRating}/5</span>
                            </>
                          ) : (
                            'New'
                          )}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#64748B] block">Cleared</span>
                        <span className="text-xs font-semibold text-[#16A34A] tabular-nums">
                          {mentor.ratingStats.completedSessions} doubts
                        </span>
                      </div>
                    </div>

                    {/* Recognition Badge */}
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="inline-flex items-center gap-1 font-medium text-[#17243A]">
                        <Award className="h-3.5 w-3.5 text-[#2563EB]" />
                        {mentor.ratingStats.recognitionBadge}
                      </span>
                      <span className="text-[#64748B] tabular-nums">
                        {mentor.ratingStats.recognitionPoints} pts
                      </span>
                    </div>

                    {/* Skill Chips */}
                    {mentor.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {mentor.skills.slice(0, 4).map((sk) => (
                          <span
                            key={sk.skillId}
                            className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-50 border border-[#E2E8F0] text-[#172033]"
                          >
                            {sk.name} · L{sk.proficiency}
                          </span>
                        ))}
                        {mentor.skills.length > 4 && (
                          <span className="text-[10px] text-[#64748B] px-1">
                            +{mentor.skills.length - 4} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[#64748B]">
                      {mentor.openSlots.length > 0
                        ? `${mentor.openSlots.length} open slot(s)`
                        : 'No open slots'}
                    </span>

                    <Button
                      size="sm"
                      variant="teal"
                      disabled={!mentor.isAvailableNow}
                      onClick={() => openBookDialog(mentor)}
                      className="text-xs h-8"
                    >
                      Book Doubt Session
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === 'sessions' ? (
        <div className="space-y-3">
          {sessions.length === 0 ? (
            <Card className="p-10 text-center border-[#E2E8F0]">
              <p className="text-sm font-semibold text-[#172033]">No doubt sessions booked yet</p>
              <p className="text-xs text-[#64748B] mt-1">
                Browse available skilled mentors and schedule a session whenever you have a blocker or question.
              </p>
            </Card>
          ) : (
            sessions.map((s) => {
              const isRequester = s.requesterId?._id === user?._id;
              const isMentor = s.mentorId?._id === user?._id;
              const isAdminOrVisitor = ['admin', 'visitor'].includes(user?.role || '');
              const canComplete = (isMentor || isRequester || isAdminOrVisitor) && ['requested', 'confirmed'].includes(s.status);
              const canConfirm = (isMentor || isAdminOrVisitor) && s.status === 'requested';
              const canCancel = (isMentor || isRequester || isAdminOrVisitor) && ['requested', 'confirmed'].includes(s.status);
              const canRate =
                s.status === 'completed' &&
                typeof s.rating !== 'number' &&
                (isRequester || isAdminOrVisitor);

              const statusColor =
                s.status === 'completed'
                  ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                  : s.status === 'confirmed'
                  ? 'bg-blue-50 text-[#2563EB] border-blue-200'
                  : s.status === 'cancelled'
                  ? 'bg-red-50 text-[#DC2626] border-red-200'
                  : 'bg-amber-50 text-[#D97706] border-amber-200';

              return (
                <Card key={s._id} className="p-4 border-[#E2E8F0] bg-white space-y-3">
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded border ${statusColor}`}
                        >
                          {s.status}
                        </span>
                        <h3 className="text-sm font-semibold text-[#172033]">{s.topic}</h3>
                        {s.skillId?.name && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-[#172033]">
                            {s.skillId.name}
                          </span>
                        )}
                        {s.taskId?.key && (
                          <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-[#2563EB] border border-blue-200">
                            {s.taskId.key}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#64748B] leading-relaxed">{s.doubtDescription}</p>
                      <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-[#64748B]">
                        <span>
                          Requester:{' '}
                          <strong className="text-[#172033]">
                            {s.requesterId?.firstName} {s.requesterId?.lastName}
                          </strong>
                        </span>
                        <span>
                          Mentor:{' '}
                          <strong className="text-[#172033]">
                            {s.mentorId?.firstName} {s.mentorId?.lastName}
                          </strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(s.scheduledDate).toISOString().split('T')[0]} · {s.timeSlot} ({s.durationMinutes}m)
                        </span>
                        <span className="inline-flex items-center gap-1 capitalize">
                          <Video className="h-3 w-3" />
                          {s.meetingMode?.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canConfirm && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={updatingSessionId === s._id}
                          onClick={() => handleStatusUpdate(s._id, 'confirmed')}
                          className="text-xs h-8"
                        >
                          Confirm
                        </Button>
                      )}
                      {canComplete && (
                        <Button
                          size="sm"
                          variant="success"
                          disabled={updatingSessionId === s._id}
                          onClick={() => handleStatusUpdate(s._id, 'completed')}
                          className="text-xs h-8 gap-1"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Complete Session
                        </Button>
                      )}
                      {canCancel && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={updatingSessionId === s._id}
                          onClick={() => handleStatusUpdate(s._id, 'cancelled')}
                          className="text-xs h-8 text-[#DC2626] hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5 mr-1" />
                          Cancel
                        </Button>
                      )}
                      {canRate && (
                        <Button
                          size="sm"
                          variant="teal"
                          onClick={() => {
                            setRatingSession(s);
                            setStarRating(5);
                            setFeedback('');
                            setRatingError(null);
                          }}
                          className="text-xs h-8 gap-1"
                        >
                          <Star className="h-3.5 w-3.5" />
                          Give Rating
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Submitted Star Rating Display */}
                  {typeof s.rating === 'number' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F5F7FA] px-3 py-2 text-xs">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Star
                              key={star}
                              className={`h-3.5 w-3.5 ${
                                star <= Math.round(s.rating)
                                  ? 'fill-[#D97706] text-[#D97706]'
                                  : 'text-slate-300'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="font-semibold text-[#172033]">
                          Rating: {s.rating} / 5
                        </span>
                      </div>
                      {s.feedback && (
                        <span className="text-[#64748B] italic">&ldquo;{s.feedback}&rdquo;</span>
                      )}
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </div>
      ) : (
        /* Mentor Recognition Leaderboard */
        <Card className="border-[#E2E8F0] bg-white overflow-hidden">
          <CardHeader className="border-b border-[#E2E8F0] pb-3">
            <CardTitle className="text-sm font-semibold text-[#172033]">
              Recognized Skilled Mentors (Ranked by Rating &amp; Sessions Cleared)
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#F5F7FA] border-b border-[#E2E8F0] text-[#64748B] font-semibold">
                  <th className="px-4 py-3">Rank</th>
                  <th className="px-4 py-3">Mentor</th>
                  <th className="px-4 py-3">Top Skills</th>
                  <th className="px-4 py-3 text-center">Sessions</th>
                  <th className="px-4 py-3 text-center">Avg Rating</th>
                  <th className="px-4 py-3 text-right">Recognition</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {leaderboard.map((entry, idx) => (
                  <tr key={entry._id} className="hover:bg-[#F5F7FA]/60 transition-colors">
                    <td className="px-4 py-3 font-semibold text-[#172033] tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <UserAvatar src={entry.avatar} name={entry.fullName} size="xs" />
                        <div>
                          <div className="font-semibold text-[#172033]">{entry.fullName}</div>
                          <div className="text-[11px] text-[#64748B]">
                            {entry.title} &bull; {entry.departmentName}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {entry.skills.length > 0 ? (
                          entry.skills.slice(0, 3).map((sk: string) => (
                            <span
                              key={sk}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-50 border border-[#E2E8F0] text-[#172033]"
                            >
                              {sk}
                            </span>
                          ))
                        ) : (
                          <span className="text-[11px] text-[#94A3B8]">{entry.role}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center font-semibold tabular-nums text-[#172033]">
                      {entry.completedSessions}
                    </td>
                    <td className="px-4 py-3 text-center tabular-nums text-[#172033]">
                      {entry.avgRating > 0 ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#172033] bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                          <Star className="h-3 w-3 fill-[#D97706] text-[#D97706]" />
                          {entry.avgRating} / 5
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-semibold text-[#17243A]">{entry.recognitionBadge}</div>
                      <div className="text-[10px] text-[#64748B] tabular-nums">
                        {entry.recognitionPoints} pts
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Book Doubt Session Modal */}
      <Dialog open={!!bookingMentor} onOpenChange={(o) => !o && setBookingMentor(null)}>
        <DialogHeader>
          <DialogTitle>Book Doubt Clearing Session</DialogTitle>
          <DialogDescription>
            Mentor: <strong className="text-[#172033]">{bookingMentor?.fullName}</strong> ({bookingMentor?.title}) &bull; {bookingMentor?.freeHours}h free on {selectedDate}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleBookSession} className="space-y-4 py-4 text-xs">
          {bookingError && (
            <div className="flex items-start gap-2 p-3 rounded-md bg-red-50 border border-red-200 text-[#DC2626]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{bookingError}</span>
            </div>
          )}

          <div>
            <label className="font-medium text-[#172033] block mb-1">Doubt Topic *</label>
            <Input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Power BI DAX Rolling Average or RAG Prompt Tuning"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-medium text-[#172033] block mb-1">Skill Area</label>
              <select
                value={selectedSkillId}
                onChange={(e) => setSelectedSkillId(e.target.value)}
                className="w-full h-9 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#172033]"
              >
                <option value="">General / Cross-Functional</option>
                {skills.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="font-medium text-[#172033] block mb-1">Related Task (Optional)</label>
              <select
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                className="w-full h-9 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#172033]"
              >
                <option value="">None</option>
                {tasks.slice(0, 25).map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.key} — {t.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="font-medium text-[#172033] block mb-1.5">
              Select Open Time Slot ({selectedDate}) *
            </label>
            <div className="flex flex-wrap gap-2">
              {bookingMentor?.openSlots.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setSelectedSlot(slot)}
                  className={`px-3 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                    selectedSlot === slot
                      ? 'bg-[#17243A] text-white border-[#17243A]'
                      : 'bg-white text-[#172033] border-[#E2E8F0] hover:bg-[#F5F7FA]'
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-medium text-[#172033] block mb-1">Duration</label>
              <select
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full h-9 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#172033]"
              >
                <option value={15}>15 minutes</option>
                <option value={30}>30 minutes</option>
                <option value={45}>45 minutes</option>
                <option value={60}>60 minutes</option>
              </select>
            </div>
            <div>
              <label className="font-medium text-[#172033] block mb-1">Mode</label>
              <select
                value={meetingMode}
                onChange={(e) => setMeetingMode(e.target.value as 'online' | 'in_person')}
                className="w-full h-9 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#172033]"
              >
                <option value="online">Online Call</option>
                <option value="in_person">In Person</option>
              </select>
            </div>
          </div>

          <div>
            <label className="font-medium text-[#172033] block mb-1">
              Describe Your Doubt / Difficulty *
            </label>
            <textarea
              rows={3}
              required
              value={doubtDescription}
              onChange={(e) => setDoubtDescription(e.target.value)}
              placeholder="Explain the error, concept, or task blocker you want cleared during this session..."
              className="w-full rounded-md border border-[#E2E8F0] bg-white p-2.5 text-xs text-[#172033] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setBookingMentor(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="teal" isLoading={isBooking}>
              Confirm Booking
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* Submit 5-Star Rating Modal */}
      <Dialog open={!!ratingSession} onOpenChange={(o) => !o && setRatingSession(null)}>
        <DialogHeader>
          <DialogTitle>Rate Completed Doubt Session</DialogTitle>
          <DialogDescription>
            How helpful was{' '}
            <strong className="text-[#172033]">
              {ratingSession?.mentorId?.firstName} {ratingSession?.mentorId?.lastName}
            </strong>{' '}
            in clearing &ldquo;{ratingSession?.topic}&rdquo;?
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmitRating} className="space-y-4 py-4 text-xs">
          {ratingError && (
            <div className="flex items-start gap-2 p-3 rounded-md bg-red-50 border border-red-200 text-[#DC2626]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{ratingError}</span>
            </div>
          )}

          <div className="space-y-2">
            <label className="font-medium text-[#172033] block">Select Star Rating *</label>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((num) => {
                const selected = starRating === num;
                const filled = num <= starRating;
                return (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setStarRating(num)}
                    className={`h-11 rounded-md border flex items-center justify-center gap-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#17243A] text-white border-[#17243A]'
                        : filled
                        ? 'bg-amber-50 text-[#172033] border-amber-200'
                        : 'bg-white text-[#64748B] border-[#E2E8F0] hover:bg-[#F5F7FA]'
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${
                        filled ? 'fill-[#D97706] text-[#D97706]' : 'text-slate-300'
                      }`}
                    />
                    <span>{num}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="font-medium text-[#172033] block mb-1">
              Feedback (Optional)
            </label>
            <textarea
              rows={2}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="e.g. Explained clearly with practical examples!"
              className="w-full rounded-md border border-[#E2E8F0] bg-white p-2.5 text-xs text-[#172033] focus:outline-none focus:ring-1 focus:ring-[#2563EB]"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setRatingSession(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="teal" isLoading={isSubmittingRating}>
              Submit Rating ({starRating}/5 ★)
            </Button>
          </DialogFooter>
        </form>
      </Dialog>
    </div>
  );
}
