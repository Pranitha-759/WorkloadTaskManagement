'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  CheckSquare,
  Activity,
  Sliders,
  Clock,
  Calendar,
  BarChart3,
  Building2,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Shield,
  Briefcase,
  X,
  Menu,
  Megaphone,
  MessageSquare,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { BrandLogo, BrandLockup } from '../ui/BrandLogo';
import { cn } from '../../utils/cn';
import { api } from '../../services/api';

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const buildNavItems = (role: string) => [
  {
    title: 'Dashboard',
    shortTitle: 'Home',
    href: `/dashboard/${role}`,
    icon: LayoutDashboard,
    roles: ['admin', 'manager', 'lead', 'employee', 'visitor'],
  },
  {
    title: 'Task Board',
    shortTitle: 'Tasks',
    href: '/dashboard/tasks',
    icon: CheckSquare,
    roles: ['admin', 'manager', 'lead', 'employee', 'visitor'],
  },
  {
    title: 'Team Chat',
    shortTitle: 'Chat',
    href: '/dashboard/chat',
    icon: MessageSquare,
    roles: ['admin', 'manager', 'lead', 'employee', 'visitor'],
  },
  {
    title: 'Workload & Capacity',
    shortTitle: 'Workload',
    href: '/dashboard/workload',
    icon: Activity,
    roles: ['admin', 'manager', 'lead', 'visitor'],
  },
  {
    title: 'Task Assignment',
    shortTitle: 'Assign',
    href: '/dashboard/smart-assign',
    icon: Sliders,
    roles: ['admin', 'manager', 'lead', 'visitor'],
  },
  {
    title: 'Doubt Sessions',
    shortTitle: 'Doubts',
    href: '/dashboard/doubt-sessions',
    icon: HelpCircle,
    roles: ['admin', 'manager', 'lead', 'employee', 'visitor'],
  },
  {
    title: 'Timesheets',
    shortTitle: 'Hours',
    href: '/dashboard/timesheets',
    icon: Clock,
    roles: ['admin', 'manager', 'lead', 'employee', 'visitor'],
  },
  {
    title: 'Leaves & Holidays',
    shortTitle: 'Leaves',
    href: '/dashboard/leaves',
    icon: Calendar,
    roles: ['admin', 'manager', 'lead', 'employee', 'visitor'],
  },
  {
    title: 'Company News',
    shortTitle: 'News',
    href: '/dashboard/announcements',
    icon: Megaphone,
    roles: ['admin', 'manager', 'lead', 'employee', 'visitor'],
  },
  {
    title: 'Reports & Analytics',
    shortTitle: 'Reports',
    href: '/dashboard/reports',
    icon: BarChart3,
    roles: ['admin', 'manager', 'visitor'],
  },
  {
    title: 'Branches & Organization',
    shortTitle: 'Org',
    href: '/dashboard/organization',
    icon: Building2,
    roles: ['admin', 'manager', 'visitor'],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  onToggle,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const role = user?.role || 'employee';
  const visibleItems = buildNavItems(role).filter((item) => item.roles.includes(role));
  const [chatUnreadCount, setChatUnreadCount] = React.useState(0);

  React.useEffect(() => {
    const loadUnread = async () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const res: any = await api.get('/chat/unread', { ttlMs: 0 });
        if (res?.success) {
          setChatUnreadCount(Number(res.data?.unreadCount || 0));
        }
      } catch {
        // Ignore unauthenticated state
      }
    };
    loadUnread();
    const timer = setInterval(loadUnread, 25000);
    window.addEventListener('worksphere:chat-unread', loadUnread);
    return () => {
      clearInterval(timer);
      window.removeEventListener('worksphere:chat-unread', loadUnread);
    };
  }, []);

  const renderSidebarContent = (isMobileDrawer: boolean) => (
    <>
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between px-3.5 bg-[#17243A] border-b border-[#1E293B]">
        <Link
          href={`/dashboard/${role}`}
          onClick={() => isMobileDrawer && onCloseMobile?.()}
          className="flex items-center overflow-hidden min-w-0"
        >
          {isMobileDrawer || !collapsed ? (
            <BrandLockup size="sm" surface="dark" />
          ) : (
            <BrandLogo size="sm" surface="dark" />
          )}
        </Link>

        {isMobileDrawer ? (
          <button
            onClick={onCloseMobile}
            className="rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors shrink-0"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            onClick={onToggle}
            className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors shrink-0"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Role Indicator Banner */}
      {(isMobileDrawer || !collapsed) && (
        <div className="px-3.5 py-2.5 bg-[#F6F8FB] border-b border-[#E2E8F0] flex items-center justify-between text-xs">
          <span className="text-[#64748B] text-[11px] font-medium">Workspace Role</span>
          <span className="inline-flex items-center gap-1 font-medium text-[#172033] capitalize bg-white px-2 py-0.5 rounded border border-[#E2E8F0] text-[11px]">
            <Shield className="h-3 w-3 text-[#64748B]" />
            {role === 'visitor' ? 'Visitor' : role}
          </span>
        </div>
      )}

      {/* Navigation List */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href !== `/dashboard/${role}` && pathname.startsWith(item.href));

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => isMobileDrawer && onCloseMobile?.()}
              title={collapsed && !isMobileDrawer ? item.title : undefined}
              className={cn(
                'group flex items-center gap-2.5 rounded-md px-2.5 h-9 text-[13px] transition-colors',
                isActive
                  ? 'bg-[#EFF6FF] text-[#17243A] font-semibold border-l-2 border-[#2563EB] rounded-l-none'
                  : 'text-[#64748B] font-medium hover:bg-[#F5F7FA] hover:text-[#172033]'
              )}
            >
              <Icon
                strokeWidth={1.75}
                className={cn(
                  'h-4 w-4 shrink-0',
                  isActive ? 'text-[#2563EB]' : 'text-[#94A3B8] group-hover:text-[#64748B]'
                )}
              />
              {(isMobileDrawer || !collapsed) && (
                <span className="flex-1 truncate flex items-center justify-between gap-2">
                  <span className="truncate">{item.title}</span>
                  {item.href === '/dashboard/chat' && chatUnreadCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#2563EB] text-white text-[10px] font-bold leading-none">
                      {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                    </span>
                  )}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer Info */}
      <div className="p-3 border-t border-[#E2E8F0]">
        {isMobileDrawer || !collapsed ? (
          <div className="flex items-center gap-2 px-1 text-xs text-[#64748B]">
            <BrandLogo size="xs" />
            <div className="truncate text-[11px] leading-tight">
              <span className="text-[#172033] font-semibold block">WorkSphere</span>
              <span className="text-[#64748B]">Workforce Operations</span>
            </div>
          </div>
        ) : (
          <div className="flex justify-center">
            <BrandLogo size="xs" />
          </div>
        )}
      </div>
    </>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:flex relative shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 z-30 select-none',
          collapsed ? 'w-16' : 'w-60'
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[82vw] h-full flex flex-col bg-white border-r border-slate-200 shadow-2xl z-10 select-none">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};

/**
 * Fixed mobile bottom tab bar for 1-thumb phone navigation
 */
export const MobileBottomNav: React.FC<{ onOpenMore: () => void }> = ({ onOpenMore }) => {
  const pathname = usePathname();
  const { user } = useAuthStore();
  const role = user?.role || 'employee';

  const coreTabs = [
    { title: 'Home', href: `/dashboard/${role}`, icon: LayoutDashboard },
    { title: 'Tasks', href: '/dashboard/tasks', icon: CheckSquare },
    { title: 'Hours', href: '/dashboard/timesheets', icon: Clock },
    { title: 'Leaves', href: '/dashboard/leaves', icon: Calendar },
  ];

  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-5 h-14">
        {coreTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            pathname === tab.href ||
            (tab.href !== `/dashboard/${role}` && pathname.startsWith(tab.href));

          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors',
                isActive ? 'text-slate-900 font-semibold' : 'text-slate-500 hover:text-slate-800'
              )}
            >
              <Icon className={cn('h-4 w-4', isActive ? 'text-indigo-600' : 'text-slate-400')} />
              <span>{tab.title}</span>
            </Link>
          );
        })}

        <button
          onClick={onOpenMore}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
        >
          <Menu className="h-4 w-4 text-slate-400" />
          <span>Menu</span>
        </button>
      </div>
    </nav>
  );
};
