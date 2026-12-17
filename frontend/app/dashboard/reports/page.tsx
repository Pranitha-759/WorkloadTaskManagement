'use client';

import React from 'react';
import { ReportCharts } from '../../../components/charts/ReportCharts';

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">Reports &amp; Analytics</h1>
        <p className="text-[13px] text-[#64748B] mt-0.5">
          Department capacity utilization, estimated vs. actual project hours, and CSV data exports
        </p>
      </div>

      <ReportCharts />
    </div>
  );
}

