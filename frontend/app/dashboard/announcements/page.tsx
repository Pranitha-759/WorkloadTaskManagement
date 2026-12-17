'use client';

import React from 'react';
import { CompanyNewsCard } from '../../../components/announcements/CompanyNewsCard';
import { useAuthStore } from '../../../store/useAuthStore';

export default function AnnouncementsPage() {
  const { user } = useAuthStore();
  const canPublish =
    user?.role === 'admin' ||
    user?.role === 'manager' ||
    user?.role === 'lead' ||
    user?.role === 'visitor';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] sm:text-2xl font-semibold tracking-tight text-[#172033]">
          Company News &amp; Announcements
        </h1>
        <p className="text-[13px] text-[#64748B] mt-0.5">
          {canPublish
            ? 'Publish official company-wide bulletins, policy updates, and operational milestones.'
            : 'Official company-wide announcements, policy updates, and leadership bulletins.'}
        </p>
      </div>

      <CompanyNewsCard limit={25} />
    </div>
  );
}
