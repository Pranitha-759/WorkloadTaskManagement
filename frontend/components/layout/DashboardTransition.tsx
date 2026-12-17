'use client';

import React from 'react';
import { usePathname } from 'next/navigation';

export const DashboardTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  return (
    <div key={pathname} className="ws-page-enter">
      {children}
    </div>
  );
};
