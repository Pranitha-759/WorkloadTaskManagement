import React from 'react';
import Link from 'next/link';
import {
  Activity,
  Sliders,
  Clock,
  BarChart3,
  Users,
  ArrowRight,
  Calendar,
  Eye,
} from 'lucide-react';
import { BrandLockup } from '../components/ui/BrandLogo';
import { PublicHeader } from '../components/layout/PublicHeader';
import { HeroOperationsPreview } from '../components/landing/HeroOperationsPreview';
import { ReviewerDemoButton } from '../components/auth/ReviewerDemoButton';

export default function HomePage() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        name: 'WorkSphere Enterprise',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'All Modern Web Browsers',
        description:
          'Centralized Team Workload & Intelligent Task Management System engineered for enterprise workforce capacity planning and skill-matched task assignment.',
        featureList: [
          'Workload tracking across per-person and per-team metrics',
          'Mathematical capacity calculation deducting holidays and leaves',
          'Interactive daily workload heatmap matrix with cell drill-downs',
          'Explainable 4-factor smart task assignment engine',
          'Proactive overload and deadline slippage surveillance alerts',
          'Daily timesheet effort logging and approval workflows',
          'Role-based access control across Admin, Manager, Lead, and Employee views',
        ],
      },
      {
        '@type': 'Organization',
        name: 'WorkSphere',
        url: 'https://worksphere.enterprise.io',
      },
    ],
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#172033] flex flex-col font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* 1. Calm Top Navigation */}
      <PublicHeader />

      {/* 2. Calm Corporate Hero & Interactive Workspace Preview */}
      <section className="relative overflow-hidden bg-white pt-14 pb-16 lg:pt-16 lg:pb-20 border-b border-[#E2E8F0]">
        <div className="mx-auto max-w-6xl px-6 text-center">
          <p className="text-xs font-medium text-[#2563EB] ws-fade-rise">
            WorkSphere Enterprise Workforce Operations
          </p>
          <h1 className="mx-auto mt-2.5 max-w-3xl text-3xl sm:text-4xl lg:text-[46px] font-semibold tracking-[-0.02em] text-[#172033] leading-[1.15] ws-fade-rise">
            Plan team workload accurately and keep delivery schedules balanced
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-sm sm:text-[15px] text-[#64748B] leading-relaxed ws-fade-rise ws-stagger-1">
            Calculate net daily capacity across 6-day schedules, dispatch tasks by verified skills, track multi-stakeholder stages, and resolve bottlenecks before deadlines slip.
          </p>

          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3 ws-fade-rise ws-stagger-2">
            <Link
              href="/demo"
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8]"
            >
              <Eye className="h-4 w-4" strokeWidth={1.75} />
              <span>Explore Live Demo (No Login)</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>
            <Link
              href="/login"
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#17243A] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E293B]"
            >
              <span>Team Sign In</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </Link>
            <Link
              href="/features"
              className="inline-flex w-full sm:w-auto items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-5 py-2.5 text-sm font-medium text-[#172033] transition-colors hover:bg-[#F8FAFC]"
            >
              Explore Features
            </Link>
          </div>

          {/* Interactive Framed Application Window */}
          <div className="mt-10 sm:mt-12">
            <HeroOperationsPreview />
          </div>
        </div>
      </section>

      {/* 3. Core Capabilities Section */}
      <section className="py-20 bg-[#F8FAFC] border-t border-slate-200/80" id="capabilities">
        <div className="mx-auto max-w-6xl px-6">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-medium text-[#2563EB]">Workforce Operations</p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-semibold text-[#172033] tracking-tight">
              Built to replace scattered workload spreadsheets
            </h2>
            <p className="mt-2.5 text-[#64748B] text-sm leading-relaxed">
              Measure availability accurately across 6-day schedules, matrix teams, and active stage pipelines from one place.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-slate-50 border border-slate-200 text-[#17243A] flex items-center justify-center mb-4">
                <Activity className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <h3 className="font-semibold text-sm text-[#172033]">Workload Tracking &amp; Heatmap</h3>
              <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
                Categorizes employees into Underutilized (0–69%), Balanced (70–89%), Near Capacity (90–100%), and Overloaded (&gt;100%).
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-slate-50 border border-slate-200 text-[#17243A] flex items-center justify-center mb-4">
                <Sliders className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <h3 className="font-semibold text-sm text-[#172033]">Smart Task Assignment</h3>
              <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
                Scores Skill Proficiency (40%), Available Capacity (35%), Schedule Freedom (15%), and Priority Alignment (10%).
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-slate-50 border border-slate-200 text-[#17243A] flex items-center justify-center mb-4">
                <Calendar className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <h3 className="font-semibold text-sm text-[#172033]">Capacity Calculation Engine</h3>
              <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
                Computes daily scheduled hours minus approved leave and regional public holidays while preventing double-deduction.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-slate-50 border border-slate-200 text-[#17243A] flex items-center justify-center mb-4">
                <Clock className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <h3 className="font-semibold text-sm text-[#172033]">Timesheet Logging &amp; Approval</h3>
              <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
                Daily time logs tied directly to assigned tasks. Approved entries increment project spent hours and variance views.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-slate-50 border border-slate-200 text-[#17243A] flex items-center justify-center mb-4">
                <Users className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <h3 className="font-semibold text-sm text-[#172033]">Multi-Team Organization</h3>
              <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
                Organization, centres, departments, and matrix teams modeled cleanly with role-scoped assignment recommendations.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="h-9 w-9 rounded-lg bg-slate-50 border border-slate-200 text-[#17243A] flex items-center justify-center mb-4">
                <BarChart3 className="h-4 w-4" strokeWidth={1.5} />
              </div>
              <h3 className="font-semibold text-sm text-[#172033]">Analytics &amp; CSV Export</h3>
              <p className="mt-1.5 text-xs text-[#64748B] leading-relaxed">
                Department utilization summaries, planned vs actual effort variance, and downloadable operational reports.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Call to Action Banner */}
      <section className="py-16 bg-[#17243A] text-white border-t border-[#1E293B]">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight">
            Explore every workspace role live
          </h2>
          <p className="mt-3 text-slate-300 text-sm max-w-xl mx-auto">
            Sign in with your WorkSphere credentials or email OTP to manage tasks, workload heatmaps, and team capacity.
          </p>
          <div className="mt-7 flex justify-center">
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-lg bg-[#2563EB] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8]"
            >
              Sign In to Workspace
            </Link>
          </div>
        </div>
      </section>

      {/* 5. Footer */}
      <footer className="mt-auto border-t border-[#E2E8F0] bg-white py-9">
        <div className="mx-auto max-w-7xl px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748B]">
          <BrandLockup size="xs" />

          <div className="flex items-center gap-6">
            <Link href="/features" className="hover:underline">
              Features
            </Link>
            <Link href="/about" className="hover:underline">
              About
            </Link>
            <Link href="/contact" className="hover:underline">
              Contact
            </Link>
            <Link href="/login" className="hover:underline">
              Login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
