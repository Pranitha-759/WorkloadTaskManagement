'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { Sidebar, MobileBottomNav } from '../../components/layout/Sidebar';
import { TopNav } from '../../components/layout/TopNav';
import { DashboardTransition } from '../../components/layout/DashboardTransition';

const CreateTaskModal = dynamic(
  () => import('../../components/tasks/CreateTaskModal').then((m) => m.CreateTaskModal),
  { ssr: false }
);
const SmartAssignModal = dynamic(
  () => import('../../components/smart-assign/SmartAssignModal').then((m) => m.SmartAssignModal),
  { ssr: false }
);
const AiCopilotDrawer = dynamic(
  () => import('../../components/ai/AiCopilotDrawer').then((m) => m.AiCopilotDrawer),
  { ssr: false }
);
import { useAuthStore } from '../../store/useAuthStore';
import { clearClientCache } from '../../services/api';
import { Task } from '../../types';
import { ChangePasswordDialog } from '../../components/auth/ChangePasswordForm';
import { BrandLockup } from '../../components/ui/BrandLogo';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isAuthenticated, isLoading, fetchCurrentUser, logout } = useAuthStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [smartAssignTask, setSmartAssignTask] = useState<Task | null>(null);
  const [showAiCopilot, setShowAiCopilot] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    fetchCurrentUser();

    const handleSessionExpired = () => {
      const hasToken =
        localStorage.getItem('worksphere_token') || sessionStorage.getItem('worksphere_token');
      if (!hasToken) {
        clearClientCache();
        logout();
        router.push('/login');
      }
    };
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'worksphere_token' && !e.newValue) {
        clearClientCache();
        logout();
        router.push('/login');
      } else if (e.key === 'worksphere_last_sync') {
        clearClientCache();
        window.dispatchEvent(new Event('worksphere:refresh'));
      }
    };
    let lastFocusSync = Date.now();
    const handleTabFocus = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastFocusSync > 60000) {
          lastFocusSync = now;
          clearClientCache();
          window.dispatchEvent(new Event('worksphere:refresh'));
        }
      }
    };

    let syncChannel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        syncChannel = new BroadcastChannel('worksphere:sync');
        syncChannel.onmessage = () => {
          clearClientCache();
          window.dispatchEvent(new Event('worksphere:refresh'));
        };
      }
    } catch {
      syncChannel = null;
    }

    let orgSocket: Socket | null = null;
    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem('worksphere_token') || sessionStorage.getItem('worksphere_token')
        : null;
    if (token) {
      const configured = process.env.NEXT_PUBLIC_API_URL || '';
      const socketUrl =
        configured && !configured.includes('localhost:5000')
          ? configured.replace(/\/api\/v1\/?$/, '')
          : undefined;
      orgSocket = io(socketUrl || '', {
        auth: { token },
        transports: ['websocket', 'polling'],
      });
      const triggerGlobalRefresh = () => {
        clearClientCache();
        window.dispatchEvent(new Event('worksphere:refresh'));
      };
      orgSocket.on('task:deleted', triggerGlobalRefresh);
      orgSocket.on('task:updated', triggerGlobalRefresh);
    }

    window.addEventListener('worksphere:session-expired', handleSessionExpired);
    window.addEventListener('storage', handleStorageChange);
    document.addEventListener('visibilitychange', handleTabFocus);
    return () => {
      window.removeEventListener('worksphere:session-expired', handleSessionExpired);
      window.removeEventListener('storage', handleStorageChange);
      document.removeEventListener('visibilitychange', handleTabFocus);
      if (syncChannel) syncChannel.close();
      if (orgSocket) orgSocket.disconnect();
    };
  }, []);

  useEffect(() => {
    // If not loading, mounted, and not authenticated, route to /login
    if (mounted && !isLoading && !isAuthenticated && typeof window !== 'undefined') {
      const token =
        localStorage.getItem('worksphere_token') || sessionStorage.getItem('worksphere_token');
      if (!token) {
        router.push('/login');
      }
    }
  }, [mounted, isLoading, isAuthenticated]);

  // Only block rendering when we have neither hydrated cached user nor mounted yet
  if (!mounted || (isLoading && !user)) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-[#F6F8FB]">
        <div className="flex flex-col items-center gap-4">
          <BrandLockup size="lg" />
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#2563EB] border-t-transparent" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh w-full max-w-full overflow-hidden bg-[#F6F8FB] text-[#172033] font-sans">
      {/* Sidebar Navigation (Desktop + Mobile Slide-Over Drawer) */}
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed(!collapsed)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
      />

      {/* Main App Container */}
      <div className="flex flex-1 min-w-0 flex-col overflow-hidden">
        <TopNav
          onOpenCreateTask={() => setShowCreateTask(true)}
          onOpenAiCopilot={() => setShowAiCopilot(true)}
          onOpenMobileMenu={() => setMobileSidebarOpen(true)}
          onOpenChangePassword={() => setShowChangePassword(true)}
        />

        {/* Content Body */}
        <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden overscroll-y-contain p-4 pb-20 sm:p-6 lg:px-8 lg:py-6 md:pb-8">
          <div className="mx-auto max-w-[1440px] min-w-0">
            <DashboardTransition>{children}</DashboardTransition>
          </div>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <MobileBottomNav onOpenMore={() => setMobileSidebarOpen(true)} />

      {/* AI Copilot Slide-Over Drawer (Loaded on demand) */}
      {showAiCopilot && (
        <AiCopilotDrawer open={showAiCopilot} onClose={() => setShowAiCopilot(false)} />
      )}

      {/* Global New Task Modal (Loaded on demand) */}
      {showCreateTask && (
        <CreateTaskModal
          open={showCreateTask}
          onOpenChange={setShowCreateTask}
          onTaskCreated={(newTask) => {
            // Immediately prompt Smart Assignment for this newly created task!
            setSmartAssignTask(newTask);
          }}
        />
      )}

      {/* Forced Onboarding or Voluntary Strong Password Change Dialog */}
      {user?.role !== 'visitor' && (Boolean(user?.mustChangePassword) || showChangePassword) && (
        <ChangePasswordDialog
          open={Boolean(user?.mustChangePassword) || showChangePassword}
          forced={Boolean(user?.mustChangePassword)}
          onOpenChange={(next) => {
            if (!user?.mustChangePassword) {
              setShowChangePassword(next);
            }
          }}
        />
      )}

      {/* Global Smart Assignment Modal (Loaded on demand) */}
      {smartAssignTask && (
        <SmartAssignModal
          task={smartAssignTask}
          open={!!smartAssignTask}
          onOpenChange={(open) => !open && setSmartAssignTask(null)}
          onAssignmentSuccess={() => {
            setSmartAssignTask(null);
            clearClientCache();
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('worksphere:refresh'));
            }
          }}
        />
      )}
    </div>
  );
}

