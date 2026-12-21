'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Eye } from 'lucide-react';
import { BrandLockup } from '../ui/BrandLogo';
import { ThemeToggle } from '../ui/ThemeToggle';

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/features', label: 'Features' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];

export const PublicHeader: React.FC = () => {
  const pathname = usePathname() || '/';

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#E2E8F0] bg-white">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center shrink-0">
          <BrandLockup size="sm" />
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-1 text-[13px] font-medium"
        >
          {NAV_LINKS.map((item) => {
            const isActive =
              item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3 py-1.5 rounded-md transition-colors ${
                  isActive
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] font-semibold'
                    : 'text-[#64748B] border border-transparent hover:bg-[#F8FAFC] hover:text-[#172033]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <ThemeToggle />
          <Link
            href="/login"
            className="text-[13px] font-medium text-[#64748B] hover:text-[#172033] transition-colors px-2.5 py-1.5"
          >
            Sign In
          </Link>
          <Link
            href="/demo"
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] px-3.5 py-2 text-[13px] font-medium text-white transition-colors"
          >
            <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Live Demo</span>
          </Link>
        </div>
      </div>

      {/* Compact mobile route strip */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-center gap-1 border-t border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2 text-xs font-medium"
      >
        {NAV_LINKS.map((item) => {
          const isActive =
            item.href === '/' ? pathname === '/' : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`px-3 py-1 rounded-md transition-colors ${
                isActive
                  ? 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] font-semibold'
                  : 'text-[#64748B] border border-transparent hover:bg-white hover:text-[#172033]'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
};
