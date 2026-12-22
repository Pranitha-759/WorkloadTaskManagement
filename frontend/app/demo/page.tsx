'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, Eye, ShieldCheck, Layers } from 'lucide-react';
import { PublicHeader } from '../../components/layout/PublicHeader';
import { useAuthStore } from '../../store/useAuthStore';
import { EVALUATOR_ROLE_CARDS, enterEvaluatorRole } from '../../components/auth/ReviewerDemoButton';

export default function LiveDemoPortalSelectorPage() {
  const { login } = useAuthStore();
  const [loadingRole, setLoadingRole] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSelectRole = async (role: 'admin' | 'manager' | 'lead' | 'employee') => {
    if (loadingRole) return;
    setError(null);
    setLoadingRole(role);
    const ok = await enterEvaluatorRole(role, login, (msg) => setError(msg));
    if (!ok) setLoadingRole(null);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#172033] flex flex-col font-sans">
      <PublicHeader />

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-10 sm:py-14 space-y-8">
        {/* Top Hero */}
        <div className="space-y-3 text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#1D4ED8] text-xs font-semibold">
            <Eye className="h-3.5 w-3.5" />
            Live Demo Workspace • No Login or OTP Required
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#172033]">
            Select a Role to Enter Its Full Portal
          </h1>
          <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
            Pick any of the 4 corporate roles below to explore its real dashboard and full features immediately.
            When you click <strong>Log out</strong> inside a portal, you will return directly to this page to try another role.
          </p>
        </div>

        {/* Same-Team End-to-End Evaluation Guide */}
        <div className="rounded-xl border border-blue-200 bg-white p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-9 w-9 rounded-lg bg-blue-50 border border-blue-200 text-[#2563EB] flex items-center justify-center shrink-0">
              <Layers className="h-4 w-4" />
            </div>
            <div className="text-xs space-y-1">
              <p className="font-semibold text-[#172033]">
                Connected Same-Team Workflow (Bangalore Technology Centre)
              </p>
              <p className="text-[#64748B] leading-relaxed">
                <strong>Monalisa Mahanta (Manager)</strong>, <strong>Khushi Bhadana (Team Lead)</strong>, and{' '}
                <strong>Shraddha Bhardwaj (Employee)</strong> are on the same Bangalore team — assign a task, submit work as Employee, review as Team Lead, and approve as Manager.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md shrink-0 self-start sm:self-center">
            <ShieldCheck className="h-3.5 w-3.5" />
            All Features Enabled
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 text-center">
            {error}
          </div>
        )}

        {/* 4 Role Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {EVALUATOR_ROLE_CARDS.map((card) => {
            const Icon = card.icon;
            const isEntering = loadingRole === card.role;

            return (
              <button
                key={card.role}
                type="button"
                onClick={() => handleSelectRole(card.role)}
                disabled={!!loadingRole}
                className={`group text-left rounded-2xl border-2 p-5 sm:p-6 transition-all cursor-pointer disabled:opacity-60 shadow-xs hover:shadow-md bg-white ${card.accentClass}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold ${card.badgeClass}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {card.label}
                  </span>
                  <span className="text-xs font-medium text-[#64748B]">{card.teamTag}</span>
                </div>

                <div className="mt-4 space-y-1.5">
                  <h2 className="text-base sm:text-lg font-bold text-[#172033] group-hover:text-[#1E3A8A] transition-colors">
                    {card.persona}
                  </h2>
                  <p className="text-xs text-[#64748B] leading-relaxed">{card.highlights}</p>
                </div>

                <div className="mt-5 pt-3.5 border-t border-slate-200/80 flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#2563EB] group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1.5">
                    <span>{isEntering ? `Opening ${card.label}...` : `Enter ${card.label}`}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] text-[#94A3B8]">
                    {card.role === 'admin'
                      ? '/dashboard/admin'
                      : card.role === 'manager'
                      ? '/dashboard/manager'
                      : card.role === 'lead'
                      ? '/dashboard/lead'
                      : '/dashboard/employee'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E2E8F0] text-xs text-[#64748B]">
          <Link href="/" className="inline-flex items-center gap-1.5 hover:text-[#172033] font-medium">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>
          <Link href="/login" className="text-[#2563EB] hover:underline font-medium">
            Have team credentials? Sign in via Email &amp; OTP &rarr;
          </Link>
        </div>
      </main>
    </div>
  );
}
