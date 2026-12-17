import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Platform Capabilities & Features',
  description:
    'Explore WorkSphere key features: Available Capacity Mathematical Engine, Interactive Workload Heatmap, 4-Factor Smart Task Assignment, and Proactive Surveillance Alerts.',
  openGraph: {
    title: 'Platform Capabilities & Features | WorkSphere Enterprise',
    description:
      'Explore WorkSphere key features: Available Capacity Mathematical Engine, Interactive Workload Heatmap, 4-Factor Smart Task Assignment, and Proactive Surveillance Alerts.',
  },
};
import {
  Activity,
  Sparkles,
  Calendar,
  Clock,
  BarChart3,
  Users,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  Cpu,
  Layers,
  Database,
  Lock,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { BrandLockup } from '../../components/ui/BrandLogo';
import { PublicHeader } from '../../components/layout/PublicHeader';

export default function FeaturesPage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col">
      {/* Header */}
      <PublicHeader />

      {/* Main Content */}
      <main className="flex-1 py-16">
        <div className="mx-auto max-w-7xl px-6 space-y-16">
          <div className="text-center max-w-3xl mx-auto">
            <span className="text-xs font-bold text-secondary uppercase tracking-widest">Platform Capabilities</span>
            <h1 className="mt-2 text-4xl font-extrabold text-slate-900 sm:text-5xl">
              Engineered for Workforce Mathematical Precision
            </h1>
            <p className="mt-4 text-slate-600 text-sm sm:text-base">
              Explore the core capabilities and enterprise engines powering WorkSphere's workforce management platform.
            </p>
          </div>

          {/* Deep Dive Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Feature 1 */}
            <div className="p-8 rounded-2xl bg-white border border-slate-200 shadow-card space-y-4">
              <div className="h-12 w-12 rounded-xl bg-blue-100 text-secondary flex items-center justify-center font-bold">
                <Activity className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">1. Available Capacity Mathematical Engine</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Computes true employee availability using the formula:
                <code className="block my-2 p-2.5 bg-slate-100 rounded-lg font-mono text-xs text-slate-800">
                  Available Capacity = Scheduled Hours - Approved Leave Hours - Public Holiday Hours
                </code>
                Handles multi-day leave bounds, public holiday deduplication, custom working schedules, and zero-capacity edge cases.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="p-8 rounded-2xl bg-white border border-slate-200 shadow-card space-y-4">
              <div className="h-12 w-12 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center font-bold">
                <Sparkles className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">2. 4-Factor Smart Task Assignment Engine</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Deterministic algorithmic recommendation model evaluating:
                <code className="block my-2 p-2.5 bg-slate-100 rounded-lg font-mono text-xs text-slate-800">
                  Score = (Skill Match × 0.40) + (Capacity × 0.35) + (Availability × 0.15) + (Priority × 0.10)
                </code>
                Filters out overloaded candidates and surfaces top 3 ranked recommendations with plain-English justifications.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="p-8 rounded-2xl bg-white border border-slate-200 shadow-card space-y-4">
              <div className="h-12 w-12 rounded-xl bg-[#EFF6FF] text-[#2563EB] border border-blue-200 flex items-center justify-center font-bold">
                <Layers className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">3. Interactive Utilization Heatmap Matrix</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Visual matrix rendering employees vertically and days horizontally. Cells are color-coded against configurable organizational thresholds: Underutilized (&le;69%), Balanced (70-89%), Near Capacity (90-100%), and Overloaded (&gt;100%).
              </p>
            </div>

            {/* Feature 4 */}
            <div className="p-8 rounded-2xl bg-white border border-slate-200 shadow-card space-y-4">
              <div className="h-12 w-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                <Clock className="h-6 w-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">4. Timesheet Tracking & Approval Accounting</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Employees record actual hours against assigned tasks. Strict separation of pending vs approved hours: only manager-approved hours increment project spent hours and update actual effort reporting.
              </p>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#E2E8F0] bg-white py-8">
        <div className="mx-auto max-w-7xl px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <BrandLockup size="xs" />
          <span>Centralized Team Workforce Operations</span>
        </div>
      </footer>
    </div>
  );
}
