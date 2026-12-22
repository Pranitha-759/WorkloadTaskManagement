'use client';

import React, { useState } from 'react';
import {
  Eye,
  ArrowRight,
  ShieldCheck,
  Users,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { UserRole } from '../../types';
import { cn } from '../../utils/cn';

export interface EvaluatorRoleCardSpec {
  role: 'admin' | 'manager' | 'lead' | 'employee';
  label: string;
  persona: string;
  teamTag: string;
  highlights: string;
  accentClass: string;
  badgeClass: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const EVALUATOR_ROLE_CARDS: EvaluatorRoleCardSpec[] = [
  {
    role: 'admin',
    label: 'Admin Portal',
    persona: 'Pranitha Saripudi • CTO & Admin',
    teamTag: 'Full Organization Control',
    highlights: 'Create Profile, Audit Trail, New Project, Edit/Delete Tasks, All Analytics & Settings',
    accentClass: 'border-blue-200 hover:border-blue-400 bg-blue-50/40',
    badgeClass: 'bg-[#1E3A8A] text-white',
    icon: ShieldCheck,
  },
  {
    role: 'manager',
    label: 'Manager Portal',
    persona: 'Monalisa Mahanta • Bangalore Team Manager',
    teamTag: 'Same Team • Approval Authority',
    highlights: 'Smart Assign, Approve Final Stage, Approve Team Leaves & Timesheets, My Team vs All Tasks',
    accentClass: 'border-emerald-200 hover:border-emerald-400 bg-emerald-50/40',
    badgeClass: 'bg-[#16A34A] text-white',
    icon: Users,
  },
  {
    role: 'lead',
    label: 'Team Lead Portal',
    persona: 'Khushi Bhadana • Bangalore Lead',
    teamTag: 'Same Team • Execution Lead',
    highlights: '+ New Sprint Task, Accept Employee Stage Submissions, Blocker Tracking, Doubt Sessions & Chat',
    accentClass: 'border-teal-200 hover:border-teal-400 bg-teal-50/40',
    badgeClass: 'bg-[#0D9488] text-white',
    icon: Sparkles,
  },
  {
    role: 'employee',
    label: 'Employee Portal',
    persona: 'Shraddha Bhardwaj • Bangalore Developer',
    teamTag: 'Same Team • Task Executor',
    highlights: 'View Assigned Tasks & Stages, Upload & Submit Work, Inline Excel Sheets, Timesheets & WFH/Leave',
    accentClass: 'border-amber-200 hover:border-amber-400 bg-amber-50/40',
    badgeClass: 'bg-[#D97706] text-white',
    icon: UserCheck,
  },
];

export async function enterEvaluatorRole(
  role: UserRole,
  loginFn: (token: string, user: any, refreshToken?: string, remember?: boolean) => void,
  onError?: (msg: string) => void
): Promise<boolean> {
  try {
    const res: any = await api.post('/auth/reviewer-demo', { role });
    if (res?.success && res?.data?.token && res?.data?.user) {
      loginFn(res.data.token, res.data.user, '', false);
      const targetRole = res.data.user.role || role;
      window.location.href = `/dashboard/${targetRole}`;
      return true;
    }
    const msg = res?.message || 'Unable to start reviewer demo session.';
    if (onError) onError(msg);
    return false;
  } catch (err: any) {
    const msg = err?.message || 'Unable to connect to server for live demo.';
    if (onError) onError(msg);
    else console.error(msg);
    return false;
  }
}

interface ReviewerDemoButtonProps {
  role?: UserRole;
  label?: string;
  showArrow?: boolean;
  className?: string;
  onError?: (msg: string) => void;
}

export const ReviewerDemoButton: React.FC<ReviewerDemoButtonProps> = ({
  role = 'visitor',
  label = 'Explore Live Demo (No Login)',
  showArrow = true,
  className,
  onError,
}) => {
  const { login } = useAuthStore();
  const [loading, setLoading] = useState(false);

  const handleEnterDemo = async () => {
    if (loading) return;
    setLoading(true);
    const ok = await enterEvaluatorRole(role, login, onError);
    if (!ok) setLoading(false);
  };

  return (
    <button
      type="button"
      onClick={handleEnterDemo}
      disabled={loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
        className
      )}
    >
      <Eye className="h-4 w-4 shrink-0" strokeWidth={1.75} />
      <span>{loading ? 'Opening Live Demo...' : label}</span>
      {showArrow && !loading && <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.75} />}
    </button>
  );
};
