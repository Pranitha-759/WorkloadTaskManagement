'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Search,
  Plus,
  LogOut,
  CheckCircle,
  CheckCircle2,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Bot,
  Eye,
  Menu,
  X,
  CheckSquare,
  Users,
  KeyRound,
  Megaphone,
  Send,
} from 'lucide-react';
import { useAuthStore, SAMPLE_EMPLOYEES } from '../../store/useAuthStore';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { UserAvatar } from '../ui/UserAvatar';
import { BrandLockup } from '../ui/BrandLogo';
import { ThemeToggle } from '../ui/ThemeToggle';
import { api } from '../../services/api';
import { NotificationItem, UserRole } from '../../types';

interface TopNavProps {
  onOpenCreateTask?: () => void;
  onOpenAiCopilot?: () => void;
  onOpenMobileMenu?: () => void;
  onOpenChangePassword?: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  onOpenCreateTask,
  onOpenAiCopilot,
  onOpenMobileMenu,
  onOpenChangePassword,
}) => {
  const router = useRouter();
  const { user, logout, switchDemoRole, switchDemoUser } = useAuthStore();

  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'work' | 'news'>('all');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNewsModal, setShowNewsModal] = useState(false);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState('Company News');
  const [newsMessage, setNewsMessage] = useState('');
  const [postingNews, setPostingNews] = useState(false);
  const [newsFeedback, setNewsFeedback] = useState('');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Global search state
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const [searchIndex, setSearchIndex] = useState<{ tasks: any[]; users: any[] } | null>(null);
  const [isLoadingSearch, setIsLoadingSearch] = useState(false);

  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setShowRoleMenu(false);
        setShowNotifMenu(false);
        setShowSearchDropdown(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowRoleMenu(false);
        setShowNotifMenu(false);
        setShowSearchDropdown(false);
        setShowLogoutConfirm(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const ensureSearchIndex = async () => {
    if (searchIndex || isLoadingSearch) return;
    setIsLoadingSearch(true);
    try {
      const [tasksRes, usersRes]: any = await Promise.all([
        api.get('/tasks', { ttlMs: 30000 }).catch(() => ({ success: false })),
        api.get('/users', { ttlMs: 30000 }).catch(() => ({ success: false })),
      ]);
      setSearchIndex({
        tasks: tasksRes?.success ? tasksRes.data || [] : [],
        users: usersRes?.success ? usersRes.data || [] : [],
      });
    } finally {
      setIsLoadingSearch(false);
    }
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !searchIndex) return { tasks: [], users: [] };
    const matchedTasks = searchIndex.tasks
      .filter(
        (t) =>
          t.key?.toLowerCase().includes(q) ||
          t.title?.toLowerCase().includes(q) ||
          t.status?.toLowerCase().includes(q)
      )
      .slice(0, 5);
    const matchedUsers = searchIndex.users
      .filter(
        (u) =>
          `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q) ||
          u.title?.toLowerCase().includes(q)
      )
      .slice(0, 4);
    return { tasks: matchedTasks, users: matchedUsers };
  }, [searchQuery, searchIndex]);

  const fetchNotifications = async (force = false) => {
    if (typeof document !== 'undefined' && document.hidden && !force) return;
    try {
      const res: any = await api.get(
        '/notifications',
        force ? { noCache: true } : { ttlMs: 30000, swr: true }
      );
      if (res.success) {
        const notifs = (res.data || []).filter(
          (n: NotificationItem) => !n.title?.toLowerCase().startsWith('security alert:')
        );
        setNotifications(notifs);
        setUnreadCount(typeof res.unreadCount === 'number' ? res.unreadCount : notifs.filter((n: NotificationItem) => !n.isRead).length);
      }
    } catch {
      // Ignore if unauthenticated
    }
  };

  useEffect(() => {
    fetchNotifications(false);
    const interval = setInterval(() => fetchNotifications(false), 60000);
    const handleRefresh = () => fetchNotifications(true);
    window.addEventListener('worksphere:refresh', handleRefresh);
    return () => {
      clearInterval(interval);
      window.removeEventListener('worksphere:refresh', handleRefresh);
    };
  }, []);

  const handleMarkAllRead = async () => {
    try {
      await api.post('/notifications/read-all');
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      console.error(err);
    }
  };

  const handleNotificationClick = async (n: NotificationItem) => {
    setShowNotifMenu(false);
    if (!n.isRead) {
      setNotifications((prev) => prev.map((item) => (item._id === n._id ? { ...item, isRead: true } : item)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
      api.patch(`/notifications/${n._id}/read`).catch(() => {});
    }
    if (n.entityType === 'task' && n.entityId) {
      router.push(`/dashboard/tasks/${n.entityId}`);
    } else if (n.entityType === 'leave') {
      router.push('/dashboard/leaves');
    } else if (n.entityType === 'timesheet') {
      router.push('/dashboard/timesheets');
    }
  };

  const canPostNews =
    user?.role === 'admin' ||
    user?.role === 'manager' ||
    user?.role === 'lead' ||
    user?.role === 'visitor';

  const handlePublishNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsTitle.trim() || !newsMessage.trim()) return;
    setPostingNews(true);
    setNewsFeedback('');
    try {
      await api.post('/notifications/announcements', {
        title: newsTitle.trim(),
        message: newsMessage.trim(),
        category: newsCategory,
      });
      setNewsTitle('');
      setNewsMessage('');
      setShowNewsModal(false);
      await fetchNotifications(true);
      window.dispatchEvent(new CustomEvent('worksphere:refresh'));
    } catch (err: any) {
      setNewsFeedback(err?.message || 'Failed to publish company news.');
    } finally {
      setPostingNews(false);
    }
  };

  const filteredNotifications = notifications.filter((n) => {
    if (notifFilter === 'news') return n.type === 'announcement';
    if (notifFilter === 'work') return n.type !== 'announcement';
    return true;
  });

  const handleLogout = () => {
    setShowRoleMenu(false);
    setShowNotifMenu(false);
    setShowSearchDropdown(false);
    setShowLogoutConfirm(true);
  };

  const confirmLogout = () => {
    setShowLogoutConfirm(false);
    const returnToDemo = Boolean(user?.isDemoEvaluator || user?.role === 'visitor');
    logout();
    if (typeof window !== 'undefined') {
      window.location.href = returnToDemo ? '/demo' : '/login';
    } else {
      router.push(returnToDemo ? '/demo' : '/login');
    }
  };

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-20 flex h-14 w-full shrink-0 items-center justify-between gap-2 sm:gap-4 border-b border-[#E2E8F0] bg-white px-3 sm:px-6"
    >
      {/* Left: Mobile Menu + Brand (xs) / Functional Global Search (sm+) */}
      <div className="flex items-center gap-2.5 min-w-0 sm:w-full sm:max-w-sm">
        <button
          onClick={onOpenMobileMenu}
          className="md:hidden rounded-md p-1.5 text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#172033] shrink-0"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="flex items-center sm:hidden">
          <BrandLockup size="xs" showTagline={false} />
        </div>

        <div className="relative w-full hidden sm:block">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => {
              setShowSearchDropdown(true);
              setShowRoleMenu(false);
              setShowNotifMenu(false);
              ensureSearchIndex();
            }}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setShowSearchDropdown(true);
              ensureSearchIndex();
            }}
            placeholder="Search tasks (WS-101) or team members"
            className="w-full h-8 rounded-md border border-[#E2E8F0] bg-[#F5F7FA] pl-8 pr-7 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] transition-[background-color,border-color] duration-150"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#172033]"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {/* Global Search Results Dropdown */}
          {showSearchDropdown && searchQuery.trim().length > 0 && (
            <div className="absolute left-0 mt-1.5 w-full min-w-[320px] rounded-lg border border-[#E2E8F0] bg-white shadow-lg z-50 overflow-hidden ws-modal-enter">
              {isLoadingSearch && !searchIndex ? (
                <div className="p-4 text-xs text-[#64748B]">Searching workspace...</div>
              ) : searchResults.tasks.length === 0 && searchResults.users.length === 0 ? (
                <div className="p-4 text-xs text-[#64748B]">
                  No tasks or team members matching &ldquo;{searchQuery}&rdquo;
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
                  {searchResults.tasks.length > 0 && (
                    <div className="p-1.5">
                      <div className="px-2 py-1 text-[11px] font-medium text-[#94A3B8] flex items-center gap-1.5">
                        <CheckSquare className="h-3 w-3" /> Tasks
                      </div>
                      {searchResults.tasks.map((t: any) => (
                        <button
                          key={t._id}
                          type="button"
                          onClick={() => {
                            setShowSearchDropdown(false);
                            setSearchQuery('');
                            router.push(`/dashboard/tasks/${t._id}`);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-md hover:bg-[#F5F7FA] text-left transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-semibold text-[#2563EB] mr-2">{t.key}</span>
                            <span className="text-[#172033] font-medium truncate">{t.title}</span>
                          </div>
                          <Badge variant="outline" className="text-[10px] capitalize shrink-0">
                            {t.status?.replace('_', ' ')}
                          </Badge>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.users.length > 0 && (
                    <div className="p-1.5">
                      <div className="px-2 py-1 text-[11px] font-medium text-[#94A3B8] flex items-center gap-1.5">
                        <Users className="h-3 w-3" /> Team Members
                      </div>
                      {searchResults.users.map((u: any) => (
                        <button
                          key={u._id}
                          type="button"
                          onClick={() => {
                            setShowSearchDropdown(false);
                            setSearchQuery('');
                            router.push(user?.role === 'employee' ? '/dashboard/employee' : '/dashboard/organization');
                          }}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-md hover:bg-[#F5F7FA] text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <UserAvatar
                              src={u.avatar}
                              name={`${u.firstName} ${u.lastName}`}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-[#172033] truncate">
                                {u.firstName} {u.lastName}
                              </div>
                              <div className="text-[11px] text-[#64748B] truncate">{u.title || u.email}</div>
                            </div>
                          </div>
                          <span className="text-[11px] capitalize text-[#64748B] shrink-0">{u.role}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* AI Assistant Trigger */}
        <button
          onClick={onOpenAiCopilot}
          className="flex items-center gap-1.5 px-2.5 h-8 rounded-md bg-[#6D28D9] hover:bg-[#5B21B6] text-white text-xs font-medium transition-colors cursor-pointer shadow-[0_1px_2px_rgba(23,36,58,0.12)]"
          title="Open AI Assistant"
        >
          <Bot className="h-3.5 w-3.5 shrink-0" />
          <span className="hidden sm:inline">AI Assistant</span>
        </button>

        {/* Quick New Task Button */}
        {user?.role !== 'employee' && (
          <Button
            size="sm"
            variant="default"
            onClick={onOpenCreateTask || (() => router.push('/dashboard/tasks?action=new'))}
            className="hidden sm:inline-flex gap-1.5 h-8 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Task</span>
          </Button>
        )}

        {/* Role Perspective Switcher */}
        {user?.role === 'visitor' ? (
          <div className="relative">
            <button
              onClick={() => {
                setShowRoleMenu(!showRoleMenu);
                setShowNotifMenu(false);
                setShowSearchDropdown(false);
              }}
              className="flex items-center gap-1.5 text-xs font-medium px-2.5 h-8 rounded-md border border-[#E2E8F0] hover:bg-[#F5F7FA] bg-white text-[#172033] transition-colors cursor-pointer"
              title="Explore portal perspectives"
            >
              <Eye className="h-3.5 w-3.5 text-[#2563EB]" />
              <span className="hidden lg:inline text-[#64748B]">Perspective:</span>
              <span className="capitalize font-semibold text-[#172033]">
                <span className="sm:hidden">Visitor</span>
                <span className="hidden sm:inline">Visitor Portal</span>
              </span>
            </button>

            {showRoleMenu && (
              <div className="absolute right-0 mt-1.5 w-72 rounded-lg border border-[#E2E8F0] bg-white p-1.5 shadow-lg z-50 ws-modal-enter max-h-[80vh] overflow-y-auto">
                <div className="px-2.5 py-1 text-[11px] font-medium text-[#2563EB]">
                  Switch Live Role Portal (No Login)
                </div>
                {([
                  { role: 'admin', label: 'Admin — Pranitha Saripudi (Full Features)' },
                  { role: 'manager', label: 'Manager — Monalisa Mahanta (Bangalore)' },
                  { role: 'lead', label: 'Team Lead — Khushi Bhadana (Bangalore)' },
                  { role: 'employee', label: 'Employee — Shraddha Bhardwaj (Bangalore)' },
                ] as { role: UserRole; label: string }[]).map((r) => (
                  <button
                    key={r.role}
                    onClick={() => {
                      setShowRoleMenu(false);
                      switchDemoRole(r.role);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-md hover:bg-blue-50 text-[#172033] font-medium transition-colors text-left cursor-pointer"
                  >
                    <span>{r.label}</span>
                  </button>
                ))}

                <div className="my-1.5 border-t border-[#E2E8F0]" />
                <div className="px-2.5 py-1 text-[11px] font-medium text-[#94A3B8]">
                  Portal Workspaces
                </div>
                {[
                  { label: 'Visitor Portal Overview', href: '/dashboard/visitor' },
                  { label: 'Admin Operations View', href: '/dashboard/admin' },
                  { label: 'Task Board & Kanban', href: '/dashboard/tasks' },
                  { label: 'Team Chat & Messages', href: '/dashboard/chat' },
                  { label: 'Workload & Capacity Heatmap', href: '/dashboard/workload' },
                  { label: 'Smart Task Assignment', href: '/dashboard/smart-assign' },
                  { label: 'Doubt Sessions', href: '/dashboard/doubt-sessions' },
                  { label: 'Timesheets & Effort', href: '/dashboard/timesheets' },
                  { label: 'Leaves & Holidays', href: '/dashboard/leaves' },
                  { label: 'Company News & Bulletins', href: '/dashboard/announcements' },
                  { label: 'Reports & Analytics', href: '/dashboard/reports' },
                  { label: 'Branches & Organization', href: '/dashboard/organization' },
                ].map((item) => (
                  <button
                    key={item.href}
                    onClick={() => {
                      setShowRoleMenu(false);
                      router.push(item.href);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-md hover:bg-[#F5F7FA] text-[#172033] transition-colors text-left cursor-pointer"
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="relative">
            <button
              onClick={() => {
                setShowRoleMenu(!showRoleMenu);
                setShowNotifMenu(false);
                setShowSearchDropdown(false);
              }}
              className="flex items-center gap-1.5 text-xs font-medium px-2.5 h-8 rounded-md border border-[#E2E8F0] hover:bg-[#F5F7FA] bg-white text-[#172033] transition-colors cursor-pointer"
              title="Switch perspective"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#64748B]" />
              <span className="hidden lg:inline text-[#64748B]">Role:</span>
              <span className="capitalize font-semibold text-[#172033]">{user?.role || 'Guest'}</span>
            </button>

            {showRoleMenu && (
              <div className="absolute right-0 mt-1.5 w-64 rounded-lg border border-[#E2E8F0] bg-white p-1.5 shadow-lg z-50 ws-modal-enter">
                <div className="px-2.5 py-1 text-[11px] font-medium text-[#94A3B8]">
                  {user?.isDemoEvaluator ? 'Switch Live Portal Role (Same Team)' : 'Leadership & Role Views'}
                </div>
                {(['admin', 'manager', 'lead', 'employee', 'visitor'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    onClick={() => {
                      setShowRoleMenu(false);
                      switchDemoRole(r);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
                      user?.role === r
                        ? 'bg-[#17243A] text-white font-medium'
                        : 'hover:bg-[#F5F7FA] text-[#172033]'
                    }`}
                  >
                    <span>
                      {r === 'admin'
                        ? 'Admin (Pranitha • Full Features)'
                        : r === 'manager'
                        ? 'Manager (Monalisa Mahanta)'
                        : r === 'lead'
                        ? 'Team Lead (Khushi Bhadana)'
                        : r === 'employee'
                        ? 'Employee (Shraddha Bhardwaj)'
                        : 'Visitor Evaluation Hub'}
                    </span>
                    {user?.role === r && <CheckCircle className="h-3.5 w-3.5 text-white" />}
                  </button>
                ))}

                <div className="my-1.5 border-t border-[#E2E8F0]" />
                <div className="px-2.5 py-1 text-[11px] font-medium text-[#94A3B8]">
                  Employee Profiles
                </div>

                <div className="max-h-48 overflow-y-auto space-y-0.5 pr-0.5">
                  {SAMPLE_EMPLOYEES.map((emp) => {
                    const isCurrent = user?.email?.toLowerCase() === emp.email.toLowerCase();
                    return (
                      <button
                        key={emp.email}
                        onClick={() => {
                          setShowRoleMenu(false);
                          switchDemoUser(emp.email, emp.password);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-md transition-colors text-left cursor-pointer ${
                          isCurrent
                            ? 'bg-[#17243A] text-white font-medium'
                            : 'hover:bg-[#F5F7FA] text-[#172033]'
                        }`}
                      >
                        <div className="truncate">
                          <div className="font-medium truncate">{emp.name}</div>
                          <div className={`text-[10px] truncate ${isCurrent ? 'text-slate-300' : 'text-[#64748B]'}`}>
                            {emp.title} {emp.branch && `• ${emp.branch}`}
                          </div>
                        </div>
                        {isCurrent && <CheckCircle className="h-3.5 w-3.5 shrink-0 ml-1.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Dark / Light Mode Toggle */}
        <ThemeToggle />

        {/* Notifications Bell */}
        <div className="relative">
          <button
            onClick={() => {
              setShowNotifMenu(!showNotifMenu);
              setShowRoleMenu(false);
              setShowSearchDropdown(false);
            }}
            className="relative rounded-md h-8 w-8 flex items-center justify-center text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#172033] transition-colors cursor-pointer"
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute right-0.5 top-0.5 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-[#DC2626] text-[10px] font-semibold text-white">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifMenu && (
            <div className="absolute right-0 mt-1.5 w-80 sm:w-[400px] rounded-lg border border-[#E2E8F0] bg-white shadow-lg z-50 ws-modal-enter overflow-hidden">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-2.5 bg-[#F5F7FA]">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-xs text-[#172033]">Work Alerts &amp; News</span>
                  {unreadCount > 0 && <Badge variant="danger">{unreadCount} new</Badge>}
                </div>
                <div className="flex items-center gap-2.5">
                  {canPostNews && (
                    <button
                      onClick={() => {
                        setShowNotifMenu(false);
                        setNewsFeedback('');
                        setShowNewsModal(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded bg-[#17243A] text-white hover:bg-[#1E293B] transition-colors cursor-pointer"
                    >
                      <Megaphone className="h-3 w-3" />
                      Post News
                    </button>
                  )}
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 px-3 py-1.5 border-b border-[#E2E8F0] bg-white">
                {(['all', 'work', 'news'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setNotifFilter(tab)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                      notifFilter === tab
                        ? 'bg-[#EFF6FF] text-[#2563EB]'
                        : 'text-[#64748B] hover:text-[#172033] hover:bg-[#F5F7FA]'
                    }`}
                  >
                    {tab === 'all' ? 'All Updates' : tab === 'work' ? 'Work & Tasks' : 'Company News'}
                  </button>
                ))}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-[#E2E8F0]">
                {filteredNotifications.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#94A3B8]">
                    {notifFilter === 'news'
                      ? 'No company news announcements posted yet.'
                      : 'No work updates or notifications yet.'}
                  </div>
                ) : (
                  filteredNotifications.map((n) => {
                    const isAnnouncement = n.type === 'announcement';
                    const isCompleted = n.type === 'task_completed';
                    const isAssigned = n.type === 'task_assigned';
                    const isCapacity = n.type === 'over_capacity' || n.type === 'workload_threshold';
                    const isDeadline = n.type === 'deadline_risk';
                    const isLeave = n.type === 'leave_status';
                    const isTimesheet = n.type === 'timesheet_status';

                    const badgeLabel = isAnnouncement
                      ? n.metadata?.category || 'Company News'
                      : isCompleted
                      ? 'Completed'
                      : isAssigned
                      ? 'Assigned'
                      : isCapacity
                      ? 'Capacity'
                      : isDeadline
                      ? 'Deadline'
                      : isLeave
                      ? 'Leave'
                      : isTimesheet
                      ? 'Timesheet'
                      : 'Update';

                    const badgeStyle = isAnnouncement
                      ? 'bg-blue-50 text-[#2563EB] border-blue-200'
                      : isCompleted
                      ? 'bg-emerald-50 text-[#16A34A] border-emerald-200'
                      : isCapacity || isLeave
                      ? 'bg-amber-50 text-[#D97706] border-amber-200'
                      : isDeadline
                      ? 'bg-red-50 text-[#DC2626] border-red-200'
                      : 'bg-slate-50 text-[#475569] border-[#E2E8F0]';

                    return (
                      <div
                        key={n._id}
                        onClick={() => handleNotificationClick(n)}
                        className={`p-3 transition-colors cursor-pointer hover:bg-[#F5F7FA] ${
                          n.isRead ? 'bg-white' : 'bg-blue-50/40'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="mt-0.5 shrink-0">
                            {isAnnouncement ? (
                              <Megaphone className="h-4 w-4 text-[#2563EB]" />
                            ) : isCompleted ? (
                              <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
                            ) : isAssigned ? (
                              <CheckSquare className="h-4 w-4 text-[#2563EB]" />
                            ) : isCapacity ? (
                              <AlertTriangle className="h-4 w-4 text-[#D97706]" />
                            ) : isDeadline ? (
                              <Clock className="h-4 w-4 text-[#DC2626]" />
                            ) : (
                              <CheckCircle className="h-4 w-4 text-[#64748B]" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-semibold text-[#172033]">{n.title}</p>
                              <span
                                className={`text-[10px] font-medium px-1.5 py-0.5 border rounded ${badgeStyle}`}
                              >
                                {badgeLabel}
                              </span>
                            </div>
                            <p className="text-xs text-[#64748B] mt-0.5 leading-snug">{n.message}</p>
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-[11px] text-[#94A3B8]">
                                {new Date(n.createdAt).toLocaleString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                              {!n.isRead && (
                                <span className="h-1.5 w-1.5 rounded-full bg-[#2563EB]" title="Unread" />
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* User Profile & Logout */}
        <div className="flex items-center gap-2 pl-2 border-l border-[#E2E8F0]">
          <UserAvatar
            src={user?.avatar}
            name={`${user?.firstName || ''} ${user?.lastName || ''}`.trim()}
            size="md"
          />
          <div className="hidden lg:flex flex-col text-left">
            <span className="text-xs font-semibold text-[#172033] leading-tight">
              {user?.firstName} {user?.lastName}
            </span>
            <span className="text-[11px] text-[#64748B] truncate max-w-[130px]">{user?.title}</span>
          </div>

          {user?.role !== 'visitor' && !user?.isDemoEvaluator && onOpenChangePassword && (
            <button
              onClick={onOpenChangePassword}
              className="rounded-md h-8 w-8 flex items-center justify-center text-[#64748B] hover:bg-[#F5F7FA] hover:text-[#172033] transition-colors cursor-pointer"
              title="Change Password"
              aria-label="Change Password"
            >
              <KeyRound className="h-4 w-4" />
            </button>
          )}

          <button
            onClick={handleLogout}
            className="rounded-md h-8 w-8 flex items-center justify-center text-[#64748B] hover:bg-red-50 hover:text-[#DC2626] transition-colors cursor-pointer"
            title="Log out"
            aria-label="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Publish Company News Modal */}
      {showNewsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4">
          <div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white shadow-xl ws-modal-enter overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 bg-[#F5F7FA]">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#2563EB]" />
                <h3 className="text-sm font-semibold text-[#172033]">Broadcast Company News</h3>
              </div>
              <button
                onClick={() => setShowNewsModal(false)}
                className="text-[#94A3B8] hover:text-[#172033] p-1 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePublishNews} className="p-5 space-y-3.5">
              {newsFeedback && (
                <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                  {newsFeedback}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1">Announcement Title</label>
                <input
                  type="text"
                  required
                  value={newsTitle}
                  onChange={(e) => setNewsTitle(e.target.value)}
                  placeholder="e.g. Q4 Sprint Review & Holiday Schedule"
                  className="w-full h-9 rounded-md border border-[#E2E8F0] px-3 text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1">Category</label>
                <select
                  value={newsCategory}
                  onChange={(e) => setNewsCategory(e.target.value)}
                  className="w-full h-9 rounded-md border border-[#E2E8F0] px-3 text-xs text-[#172033] bg-white focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="Company News">Company News</option>
                  <option value="Policy Update">Policy Update</option>
                  <option value="Milestone">Milestone &amp; Release</option>
                  <option value="HR & Culture">HR &amp; Culture</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#172033] mb-1">Message to Workforce</label>
                <textarea
                  required
                  rows={4}
                  value={newsMessage}
                  onChange={(e) => setNewsMessage(e.target.value)}
                  placeholder="Share an official organizational update delivered to all active team members..."
                  className="w-full rounded-md border border-[#E2E8F0] p-3 text-xs text-[#172033] focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowNewsModal(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={postingNews}>
                  <Send className="h-3.5 w-3.5" />
                  {postingNews ? 'Broadcasting...' : 'Publish to All Staff'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Logout Confirmation Popup */}
      {showLogoutConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
          onClick={() => setShowLogoutConfirm(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-confirm-title"
        >
          <div
            className="w-full max-w-sm rounded-lg border border-[#E2E8F0] bg-white shadow-xl ws-modal-enter overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-full bg-red-50 border border-red-200 flex items-center justify-center text-[#DC2626] shrink-0">
                  <LogOut className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <h3 id="logout-confirm-title" className="text-sm font-semibold text-[#172033]">
                    Are you sure you want to log out?
                  </h3>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                    You are currently signed in as{' '}
                    <span className="font-medium text-[#172033]">
                      {user?.firstName} {user?.lastName}
                    </span>
                    {user?.role ? ` (${user.role === 'lead' ? 'Team Lead' : user.role})` : ''}.
                    {user?.isDemoEvaluator || user?.role === 'visitor'
                      ? ' Logging out will return you to the 4-role Live Demo selector.'
                      : ' You will need to sign in again to access your workspace.'}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-5 py-3 bg-[#F5F7FA] border-t border-[#E2E8F0]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowLogoutConfirm(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={confirmLogout}
                className="bg-[#DC2626] hover:bg-[#B91C1C] text-white border-transparent gap-1.5"
              >
                <LogOut className="h-3.5 w-3.5" />
                Yes, Log Out
              </Button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
