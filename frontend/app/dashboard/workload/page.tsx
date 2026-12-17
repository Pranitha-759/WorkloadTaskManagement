'use client';

import React, { useState } from 'react';
import { useAuthStore } from '../../../store/useAuthStore';
import { WorkloadHeatmap } from '../../../components/heatmap/WorkloadHeatmap';
import { TeamWorkloadView } from '../../../components/workload/TeamWorkloadView';
import { AtRiskAlertsView } from '../../../components/workload/AtRiskAlertsView';
import { Layers, Users, AlertTriangle, Grid } from 'lucide-react';

export default function WorkloadPage() {
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'heatmap' | 'teams' | 'alerts'>('heatmap');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">
            Workload &amp; Capacity
          </h1>
          <p className="text-[13px] text-[#64748B] mt-0.5">
            {user?.role === 'lead'
              ? 'Your supervised team task commitments and allocation against available working capacity'
              : 'Team task commitments and allocation against available working capacity'}
          </p>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center p-0.5 bg-slate-100 rounded-md border border-slate-200 self-start sm:self-auto">
          <button
            onClick={() => setActiveTab('heatmap')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${
              activeTab === 'heatmap'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            Heatmap Matrix
          </button>
          <button
            onClick={() => setActiveTab('teams')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${
              activeTab === 'teams'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Team Workload
          </button>
          <button
            onClick={() => setActiveTab('alerts')}
            className={`flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium transition-colors ${
              activeTab === 'alerts'
                ? 'bg-white text-red-600 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 text-red-500" />
            Overload Alerts
          </button>
        </div>
      </div>

      {activeTab === 'heatmap' && <WorkloadHeatmap />}
      {activeTab === 'teams' && <TeamWorkloadView />}
      {activeTab === 'alerts' && <AtRiskAlertsView />}
    </div>
  );
}
