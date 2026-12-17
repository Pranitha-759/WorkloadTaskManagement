'use client';

import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export const PwaInstallManager: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Register service worker when supported in secure contexts (localhost / HTTPS)
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Silently ignore on insecure HTTP LAN origins
      });
    }

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as any).standalone);
    if (standalone) {
      setIsInstalled(true);
      return;
    }

    if (sessionStorage.getItem('ws_pwa_dismissed') === '1') {
      setDismissed(true);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIosTip(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);

    // Detect iPhone / iPad Safari
    const ua = window.navigator.userAgent || '';
    const isIos = /iPhone|iPad|iPod/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
    if (isIos && isSafari) {
      setShowIosTip(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setDeferredPrompt(null);
      setIsInstalled(true);
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('ws_pwa_dismissed', '1');
    }
  };

  if (isInstalled || dismissed || (!deferredPrompt && !showIosTip)) {
    return null;
  }

  return (
    <div className="fixed bottom-20 md:bottom-4 left-3 right-3 md:left-4 md:right-auto md:max-w-sm z-40 rounded-xl border border-slate-200 bg-white/95 backdrop-blur-md shadow-lg p-3 flex items-center gap-3 ws-fade-rise">
      <BrandLogo size="sm" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-slate-900 truncate">Install WorkSphere App</p>
        {deferredPrompt ? (
          <p className="text-[11px] text-slate-500">Add to home screen for instant app access</p>
        ) : (
          <p className="text-[11px] text-slate-500 flex items-center gap-1 flex-wrap">
            Tap <Share className="h-3 w-3 text-blue-600 inline" /> then{' '}
            <span className="font-medium text-slate-700">&ldquo;Add to Home Screen&rdquo;</span>
          </p>
        )}
      </div>

      {deferredPrompt && (
        <button
          onClick={handleInstallClick}
          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-slate-800 shrink-0 cursor-pointer"
        >
          <Download className="h-3 w-3" />
          Install
        </button>
      )}

      <button
        onClick={handleDismiss}
        aria-label="Dismiss install prompt"
        className="p-1 text-slate-400 hover:text-slate-700 rounded shrink-0 cursor-pointer"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
};
