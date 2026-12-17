import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'About WorkSphere Enterprise',
  description:
    'WorkSphere is built for operations and project management teams to deliver deterministic, explainable workforce resource planning and workload balance.',
  openGraph: {
    title: 'About WorkSphere Enterprise | Workforce Intelligence',
    description:
      'WorkSphere is built for operations and project management teams to deliver deterministic, explainable workforce resource planning and workload balance.',
  },
};
import { Activity, ShieldCheck, Users, Target, ArrowRight } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { PublicHeader } from '../../components/layout/PublicHeader';
import { BrandLockup } from '../../components/ui/BrandLogo';

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#172033] font-sans flex flex-col">
      {/* Header */}
      <PublicHeader />

      <main className="flex-1 py-16">
        <div className="mx-auto max-w-4xl px-6 space-y-12">
          <div className="text-center space-y-4">
            <span className="text-xs font-bold text-secondary uppercase tracking-widest">About WorkSphere</span>
            <h1 className="text-4xl font-extrabold text-slate-900">Empowering High-Performing Workforces</h1>
            <p className="text-slate-600 text-base leading-relaxed">
              WorkSphere was engineered to address one of enterprise operations' most critical pain points:
              managers guessing who has capacity to take on critical tasks, while employees quietly suffer burnout under unbalanced workloads.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-center">
            <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-subtle">
              <Users className="h-8 w-8 text-secondary mx-auto mb-3" />
              <h3 className="font-bold text-slate-900 text-lg">1,000+ Scale</h3>
              <p className="text-xs text-slate-500 mt-1">Designed for medium-to-large enterprises with complex hierarchies.</p>
            </div>
            <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-subtle">
              <Target className="h-8 w-8 text-teal-600 mx-auto mb-3" />
              <h3 className="font-bold text-slate-900 text-lg">Mathematical Accuracy</h3>
              <p className="text-xs text-slate-500 mt-1">Capacity calculations account for holidays, approved leaves, and shifts.</p>
            </div>
            <div className="p-6 rounded-xl bg-white border border-slate-200 shadow-subtle">
              <ShieldCheck className="h-8 w-8 text-purple-600 mx-auto mb-3" />
              <h3 className="font-bold text-slate-900 text-lg">Explainable Logic</h3>
              <p className="text-xs text-slate-500 mt-1">Deterministic smart task matching without opaque black boxes.</p>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-8">
        <div className="mx-auto max-w-7xl px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#64748B]">
          <BrandLockup size="xs" />
          <span>Centralized Team Workforce Operations</span>
        </div>
      </footer>
    </div>
  );
}

