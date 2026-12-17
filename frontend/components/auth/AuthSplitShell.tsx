'use client';

import React from 'react';
import Link from 'next/link';
import { Users, BarChart3, TrendingUp } from 'lucide-react';
import { BrandLockup } from '../ui/BrandLogo';
import { ThemeToggle } from '../ui/ThemeToggle';

interface AuthSplitShellProps {
  children: React.ReactNode;
}

const FEATURE_HIGHLIGHTS = [
  {
    icon: Users,
    label: 'Manage Teams Efficiently',
  },
  {
    icon: BarChart3,
    label: 'Track Performance in Real Time',
  },
  {
    icon: TrendingUp,
    label: 'Improve Workforce Productivity',
  },
];

export const AuthSplitShell: React.FC<AuthSplitShellProps> = ({ children }) => {
  return (
    <div className="min-h-dvh w-full bg-white text-[#172033] flex flex-col lg:flex-row font-sans">
      {/* Left Brand & Workforce Operations Panel (50% Desktop) */}
      <aside className="hidden lg:flex lg:w-1/2 bg-[#F3F7FD] border-r border-[#E2E8F0] px-8 py-8 xl:px-12 xl:py-10 flex-col justify-center">
        <div className="mx-auto flex h-full max-h-[720px] w-full max-w-[620px] flex-col justify-between gap-6">
          {/* Top-Left Brand Lockup */}
          <div className="flex items-center justify-start">
            <Link href="/" className="inline-flex items-center">
              <BrandLockup size="md" align="left" showTagline={true} />
            </Link>
          </div>

          {/* Core Value Proposition & Balanced Bottom-Right Illustration */}
          <div className="my-auto flex flex-col gap-6 xl:gap-8">
            <div className="space-y-3 text-left max-w-[490px]">
              <h1 className="text-[30px] xl:text-[35px] font-bold tracking-tight text-[#17243A] leading-[1.18]">
                Powering workforce operations for{' '}
                <span className="text-[#2563EB]">modern teams</span>
              </h1>
              <p className="text-[14px] xl:text-[15px] text-[#64748B] leading-relaxed">
                Plan, manage, and grow your workforce with one centralized platform.
              </p>
            </div>

            {/* Bottom Row: Minimal Feature Highlights Left + Workforce Illustration Bottom-Right */}
            <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[auto_1fr] xl:items-end xl:gap-5">
              <ul className="space-y-3 shrink-0" aria-label="WorkSphere highlights">
                {FEATURE_HIGHLIGHTS.map(({ icon: Icon, label }) => (
                  <li key={label} className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#E6EFFC] text-[#2563EB]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-[13px] xl:text-[14px] font-medium text-[#172033]">
                      {label}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="flex justify-end items-end w-full">
                <div
                  style={{
                    WebkitMaskImage:
                      'radial-gradient(ellipse 92% 90% at 50% 50%, rgba(0,0,0,1) 74%, rgba(0,0,0,0) 100%)',
                    maskImage:
                      'radial-gradient(ellipse 92% 90% at 50% 50%, rgba(0,0,0,1) 74%, rgba(0,0,0,0) 100%)',
                  }}
                  className="w-full max-w-[260px] xl:max-w-[320px]"
                >
                  <img
                    src="/images/worksphere-workforce-hero.jpg"
                    alt="Team collaboration and workforce analytics dashboard"
                    className="w-full h-auto object-contain select-none"
                    draggable={false}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Subtle Bottom Spacer for Visual Equilibrium */}
          <div className="h-1" aria-hidden="true" />
        </div>
      </aside>

      {/* Right Authentication Form Panel (50% Desktop, 100% Mobile) */}
      <main className="w-full lg:w-1/2 min-h-dvh flex flex-col justify-between bg-white px-5 py-6 sm:px-10 lg:px-14">
        {/* Mobile Brand Header */}
        <div className="flex items-center justify-between lg:justify-end">
          <Link href="/" className="lg:hidden inline-flex items-center">
            <BrandLockup size="sm" />
          </Link>
          <div className="flex items-center gap-2.5">
            <ThemeToggle showLabel />
            <Link
              href="/"
              className="text-xs font-medium text-[#64748B] hover:text-[#172033] transition-colors"
            >
              &larr; Public Website
            </Link>
          </div>
        </div>

        {/* Centered Form Area */}
        <div className="mx-auto w-full max-w-[380px] my-auto py-6">
          {children}
        </div>

        {/* Clean Footer */}
        <div className="text-center text-[11px] text-[#94A3B8]">
          WorkSphere &bull; Workforce Operations
        </div>
      </main>
    </div>
  );
};
