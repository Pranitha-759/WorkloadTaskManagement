'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
  Shield,
  ShieldCheck,
  Mail,
  ArrowRight,
  AlertCircle,
  RefreshCw,
  ArrowLeft,
  Eye,
  EyeOff,
  User as UserIcon,
  Info,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { ChangePasswordForm } from '../../components/auth/ChangePasswordForm';
import {
  EVALUATOR_ROLE_CARDS,
  enterEvaluatorRole,
} from '../../components/auth/ReviewerDemoButton';

interface OtpChallengeState {
  otpToken: string;
  maskedEmail: string;
  expiresInSeconds: number;
  deliveryChannel: 'email';
  mode?: 'user' | 'visitor';
}

interface GoogleStatusState {
  checked: boolean;
  configured: boolean;
  requiredEnv: string[];
}

function GoogleLogoIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

const getGoogleOAuthUrl = (redirectOrigin: string, mode: 'team' | 'visitor' = 'team'): string => {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  const base =
    !configured || configured.includes('localhost:5000') ? '/api/v1' : configured.replace(/\/$/, '');
  return `${base}/auth/google?redirectOrigin=${encodeURIComponent(redirectOrigin)}&mode=${mode}`;
};

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_not_configured: 'Google OAuth is not configured on this server yet.',
  missing_oauth_code: 'Google sign-in was cancelled or did not return an authorization code.',
  invalid_oauth_state: 'Google sign-in state expired. Please try again.',
  token_exchange_failed: 'Failed to exchange Google authorization code. Check callback URL settings.',
  unverified_google_email: 'Your Google account email must be verified before signing in.',
  account_not_provisioned:
    'No active WorkSphere team account matches that Google email. Use Visitor Access to evaluate via Google.',
  oauth_failed: 'Google authentication failed. Please try again.',
};

export default function LoginPage() {
  const { login } = useAuthStore();
  const [demoRoleLoading, setDemoRoleLoading] = useState<string | null>(null);

  const handleInstantRoleEntry = async (role: 'admin' | 'manager' | 'lead' | 'employee' | 'visitor') => {
    if (demoRoleLoading) return;
    setError(null);
    setDemoRoleLoading(role);
    const ok = await enterEvaluatorRole(role, login, (msg) => setError(msg));
    if (!ok) setDemoRoleLoading(null);
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [authTab, setAuthTab] = useState<'team' | 'visitor'>('team');
  const [visitorName, setVisitorName] = useState('');
  const [visitorContact, setVisitorContact] = useState('');

  const [otpChallenge, setOtpChallenge] = useState<OtpChallengeState | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpRemainingSec, setOtpRemainingSec] = useState(0);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [otpInfoMsg, setOtpInfoMsg] = useState<string | null>(null);
  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);
  const verifyingOtpRef = useRef(false);
  const otpSuccessRef = useRef(false);

  const [googleStatus, setGoogleStatus] = useState<GoogleStatusState>({
    checked: false,
    configured: false,
    requiredEnv: ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_CALLBACK_URL'],
  });
  const [showGoogleConfigNotice, setShowGoogleConfigNotice] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requirePasswordSetup, setRequirePasswordSetup] = useState(false);

  useEffect(() => {
    let active = true;

    // Wake backend service (especially Render free tier) while user enters credentials
    const configuredApi = process.env.NEXT_PUBLIC_API_URL;
    const healthUrl =
      configuredApi && !configuredApi.includes('localhost:5000')
        ? `${configuredApi.replace(/\/api\/v1\/?$/, '')}/health`
        : '/api/v1/auth/google/status';
    fetch(healthUrl, { method: 'GET' }).catch(() => {});

    const loadGoogleStatus = async () => {
      try {
        const res: any = await api.get('/auth/google/status');
        if (active && res?.success && res.data) {
          setGoogleStatus({
            checked: true,
            configured: Boolean(res.data.configured),
            requiredEnv: Array.isArray(res.data.requiredEnv)
              ? res.data.requiredEnv
              : ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_CALLBACK_URL'],
          });
        }
      } catch {
        if (active) {
          setGoogleStatus((prev) => ({ ...prev, checked: true, configured: false }));
        }
      }
    };

    const handleGoogleRedirectParams = async () => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const googleSession = params.get('googleSession');
      const oauthError = params.get('oauthError');

      if (!googleSession && !oauthError) return;

      window.history.replaceState({}, '', '/login');

      if (oauthError) {
        if (active) setError(OAUTH_ERROR_MESSAGES[oauthError] || oauthError);
        return;
      }

      if (googleSession) {
        setGoogleLoading(true);
        setError(null);
        try {
          const res: any = await api.post('/auth/google/exchange', { googleSession });
          if (res.success && res.data?.token) {
            const savedRemember = sessionStorage.getItem('ws_remember_me') !== 'false';
            sessionStorage.removeItem('ws_remember_me');
            login(res.data.token, res.data.user, res.data.refreshToken || undefined, savedRemember);

            if (res.data.user?.mustChangePassword) {
              if (active) setRequirePasswordSetup(true);
              return;
            }
            window.location.href = `/dashboard/${res.data.user.role || 'employee'}`;
          } else if (active) {
            setError(res.message || 'Google authentication failed');
          }
        } catch (err: any) {
          if (active) {
            setError(err.message || 'Unable to complete Google authentication');
          }
        } finally {
          if (active) setGoogleLoading(false);
        }
      }
    };

    loadGoogleStatus();
    handleGoogleRedirectParams();

    return () => {
      active = false;
    };
  }, [login]);

  useEffect(() => {
    if (!otpChallenge) return;
    const interval = setInterval(() => {
      setOtpRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [otpChallenge]);

  const startOtpFlow = async (targetEmail: string, targetPassword: string) => {
    verifyingOtpRef.current = false;
    otpSuccessRef.current = false;
    setIsLoading(true);
    setError(null);
    setOtpInfoMsg(null);
    setShowGoogleConfigNotice(false);

    try {
      const res: any = await api.post('/auth/login-otp', {
        email: targetEmail.trim(),
        password: targetPassword.replace(/^[\s\u00A0]+|[\s\u00A0]+$/g, ''),
      });

      if (res.success && res.data?.requiresOtp) {
        setOtpChallenge(res.data);
        setOtpDigits(['', '', '', '', '', '']);
        setOtpRemainingSec(res.data.expiresInSeconds || 300);
        setResendCooldownSec(30);
        setTimeout(() => otpInputsRef.current[0]?.focus(), 80);
      } else if (res.success && res.data?.token && res.data?.user) {
        login(res.data.token, res.data.user, res.data.refreshToken || undefined, rememberMe);
        if (res.data.user?.mustChangePassword) {
          setRequirePasswordSetup(true);
          return;
        }
        window.location.href = `/dashboard/${res.data.user.role || 'employee'}`;
      } else {
        setError(res.message || 'Unable to generate verification code');
      }
    } catch (err: any) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await startOtpFlow(email, password);
  };

  const handleGoogleContinue = async (mode: 'team' | 'visitor' = authTab) => {
    setError(null);
    setGoogleLoading(true);

    try {
      let configured = googleStatus.configured;
      if (!googleStatus.checked) {
        const res: any = await api.get('/auth/google/status');
        configured = Boolean(res?.data?.configured);
        setGoogleStatus({
          checked: true,
          configured,
          requiredEnv: Array.isArray(res?.data?.requiredEnv)
            ? res.data.requiredEnv
            : googleStatus.requiredEnv,
        });
      }

      if (!configured) {
        setShowGoogleConfigNotice(true);
        setGoogleLoading(false);
        return;
      }

      if (typeof window !== 'undefined') {
        sessionStorage.setItem('ws_remember_me', rememberMe ? 'true' : 'false');
        window.location.href = getGoogleOAuthUrl(window.location.origin, mode);
      }
    } catch {
      setShowGoogleConfigNotice(true);
      setGoogleLoading(false);
    }
  };

  const renderGoogleAuthSection = (mode: 'team' | 'visitor') => (
    <>
      <div className="relative py-1">
        <div className="absolute inset-0 flex items-center" aria-hidden="true">
          <div className="w-full border-t border-[#E2E8F0]" />
        </div>
        <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
          <span className="bg-white px-2.5 text-[#94A3B8]">or</span>
        </div>
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => handleGoogleContinue(mode)}
          disabled={googleLoading || isLoading}
          className="w-full h-10 rounded-md border border-[#E2E8F0] bg-white hover:bg-[#F6F8FB] active:bg-[#EEF2F6] px-4 flex items-center justify-center gap-2.5 text-[13px] font-medium text-[#172033] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <GoogleLogoIcon className="h-4 w-4 shrink-0" />
          <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
        </button>

        {showGoogleConfigNotice && !googleStatus.configured && (
          <div className="p-3 rounded-md bg-[#F6F8FB] border border-[#E2E8F0] text-[11px] text-[#64748B] space-y-1.5">
            <p className="font-semibold text-[#172033]">
              Google OAuth is not configured on this server
            </p>
            <p className="leading-relaxed">
              Configure{' '}
              {googleStatus.requiredEnv.map((envName, idx) => (
                <React.Fragment key={envName}>
                  {idx > 0 && ', '}
                  <code className="px-1 py-0.5 rounded bg-white border border-[#E2E8F0] text-[#172033]">
                    {envName}
                  </code>
                </React.Fragment>
              ))}{' '}
              in the backend environment to enable single sign-on with Google.
            </p>
          </div>
        )}
      </div>
    </>
  );

  const handleVisitorOtpRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    verifyingOtpRef.current = false;
    otpSuccessRef.current = false;
    setIsLoading(true);
    setError(null);
    setOtpInfoMsg(null);

    try {
      const res: any = await api.post('/auth/visitor-otp', {
        contact: visitorContact.trim(),
        name: visitorName.trim() || undefined,
      });

      if (res.success && res.data?.requiresOtp) {
        setOtpChallenge({ ...res.data, mode: 'visitor' });
        setOtpDigits(['', '', '', '', '', '']);
        setOtpRemainingSec(res.data.expiresInSeconds || 300);
        setResendCooldownSec(30);
        setTimeout(() => otpInputsRef.current[0]?.focus(), 80);
      } else {
        setError(res.message || 'Unable to send verification code');
      }
    } catch (err: any) {
      setError(err.message || 'Enter a valid email address');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent, codeOverride?: string) => {
    if (e) e.preventDefault();
    if (!otpChallenge || verifyingOtpRef.current || otpSuccessRef.current) return;

    const code = (codeOverride || otpDigits.join('')).trim();
    if (code.length !== 6) {
      setError('Please enter all 6 digits of your verification code.');
      return;
    }

    verifyingOtpRef.current = true;
    setIsLoading(true);
    setError(null);

    try {
      const verifyEndpoint =
        otpChallenge.mode === 'visitor' ? '/auth/visitor-verify' : '/auth/verify-otp';
      const res: any = await api.post(
        verifyEndpoint,
        {
          otpToken: otpChallenge.otpToken,
          otp: code,
        },
        { timeoutMs: 25000 }
      );

      if (res.success && res.data?.token) {
        otpSuccessRef.current = true;
        setError(null);
        setOtpInfoMsg('Verification complete — entering WorkSphere...');
        const persistSession = otpChallenge.mode === 'visitor' ? false : rememberMe;
        login(res.data.token, res.data.user, res.data.refreshToken || undefined, persistSession);
        if (res.data.user?.mustChangePassword) {
          setOtpChallenge(null);
          setRequirePasswordSetup(true);
          return;
        }
        window.location.href = `/dashboard/${res.data.user.role || 'employee'}`;
        return;
      }
      if (!otpSuccessRef.current) {
        setError(res.message || 'OTP verification failed');
      }
    } catch (err: any) {
      if (!otpSuccessRef.current) {
        setError(err.message || 'Invalid verification code');
      }
    } finally {
      verifyingOtpRef.current = false;
      if (!otpSuccessRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleResendOtp = async () => {
    if (!otpChallenge || resendCooldownSec > 0) return;
    verifyingOtpRef.current = false;
    otpSuccessRef.current = false;
    setIsLoading(true);
    setError(null);
    setOtpInfoMsg(null);

    try {
      const res: any = await api.post('/auth/resend-otp', {
        otpToken: otpChallenge.otpToken,
      });

      if (res.success && res.data?.otpToken) {
        setOtpChallenge(res.data);
        setOtpDigits(['', '', '', '', '', '']);
        setOtpRemainingSec(res.data.expiresInSeconds || 300);
        setResendCooldownSec(30);
        setOtpInfoMsg('A fresh 6-digit verification code has been issued.');
        setTimeout(() => otpInputsRef.current[0]?.focus(), 80);
      }
    } catch (err: any) {
      setError(err.message || 'Could not resend verification code');
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpDigitChange = (idx: number, rawVal: string) => {
    if (error) setError(null);
    const cleaned = rawVal.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...otpDigits];
      next[idx] = '';
      setOtpDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      pasted.forEach((d, i) => {
        next[i] = d;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(pasted.length, 5);
      otpInputsRef.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[idx] = cleaned;
    setOtpDigits(next);
    if (idx < 5) {
      otpInputsRef.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpInputsRef.current[idx - 1]?.focus();
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <AuthSplitShell>
      <div className="space-y-6 ws-fade-rise">
        {/* Heading */}
        <div className="space-y-1.5">
          <h2 className="text-[24px] font-bold tracking-tight text-[#172033]">
            {requirePasswordSetup
              ? 'Create Password'
              : otpChallenge
              ? otpChallenge.mode === 'visitor'
                ? 'Verify Visitor OTP'
                : 'Verify Your Identity'
              : authTab === 'visitor'
              ? 'Visitor Access'
              : 'Welcome back'}
          </h2>
          <p className="text-[13px] text-[#64748B] leading-relaxed">
            {requirePasswordSetup
              ? 'Create a strong personal password to finish setting up your account.'
              : otpChallenge
              ? `Enter the 6-digit security code sent to ${otpChallenge.maskedEmail}.`
              : authTab === 'visitor'
              ? 'Enter your email for one-time OTP verification and restricted evaluator access.'
              : 'Sign in with your WorkSphere email and password.'}
          </p>
        </div>

        {requirePasswordSetup ? (
          <ChangePasswordForm
            initialCurrentPassword={password}
            forced={true}
            onSuccess={(updatedUser) => {
              window.location.href = `/dashboard/${updatedUser?.role || 'employee'}`;
            }}
          />
        ) : otpChallenge ? (
          <form onSubmit={(e) => handleVerifyOtp(e)} className="space-y-4 text-xs ws-fade-rise">
            <div className="flex items-center justify-between p-3 rounded-md bg-[#F6F8FB] border border-[#E2E8F0]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#16A34A] shrink-0" />
                <div>
                  <span className="font-medium text-[#172033] block">OTP Sent to Email</span>
                  <span className="text-[11px] text-[#64748B]">{otpChallenge.maskedEmail}</span>
                </div>
              </div>
              <span
                className={`font-mono text-xs font-semibold tabular-nums px-2 py-0.5 rounded border ${
                  otpRemainingSec > 60
                    ? 'bg-white border-[#E2E8F0] text-[#172033]'
                    : 'bg-red-50 border-red-200 text-[#DC2626]'
                }`}
              >
                {formatTimer(otpRemainingSec)}
              </span>
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 text-[#DC2626] rounded-md text-xs">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="flex-1 min-w-0 break-words leading-relaxed">{error}</span>
              </div>
            )}

            {otpInfoMsg && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-[#16A34A] rounded-md text-xs font-medium">
                {otpInfoMsg}
              </div>
            )}

            <div>
              <label className="font-medium text-[#172033] block mb-2">
                6-Digit Security Code
              </label>
              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpInputsRef.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    className="h-11 w-full rounded-md border border-[#E2E8F0] bg-[#F6F8FB] focus:bg-white text-center font-mono text-base font-semibold text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] transition-colors tabular-nums"
                    aria-label={`OTP digit ${idx + 1}`}
                  />
                ))}
              </div>
            </div>

            <Button
              type="submit"
              variant="default"
              className="w-full h-10 gap-2 font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
              isLoading={isLoading}
              disabled={otpRemainingSec === 0 || isLoading}
            >
              <span>{isLoading ? 'Verifying...' : 'Verify & Continue'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>

            <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] text-xs">
              <button
                type="button"
                onClick={() => {
                  verifyingOtpRef.current = false;
                  otpSuccessRef.current = false;
                  setOtpChallenge(null);
                  setError(null);
                  setOtpInfoMsg(null);
                }}
                className="inline-flex items-center gap-1 text-[#64748B] hover:text-[#172033] font-medium cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Change account
              </button>

              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resendCooldownSec > 0 || isLoading}
                className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium disabled:text-[#94A3B8] cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {resendCooldownSec > 0 ? `Resend in ${resendCooldownSec}s` : 'Resend OTP'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {/* Top Mode Switcher: Team Sign In | Visitor Access */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-md bg-[#F6F8FB] border border-[#E2E8F0] text-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('team');
                  setError(null);
                  setShowGoogleConfigNotice(false);
                }}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded font-medium transition-colors cursor-pointer ${
                  authTab === 'team'
                    ? 'bg-white text-[#172033] shadow-xs border border-[#E2E8F0]'
                    : 'text-[#64748B] hover:text-[#172033]'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                <span>Team Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('visitor');
                  setError(null);
                  setShowGoogleConfigNotice(false);
                }}
                className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded font-medium transition-colors cursor-pointer ${
                  authTab === 'visitor'
                    ? 'bg-white text-[#172033] shadow-xs border border-[#E2E8F0]'
                    : 'text-[#64748B] hover:text-[#172033]'
                }`}
              >
                <Eye className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>Visitor Access</span>
              </button>
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 text-[#DC2626] rounded-md text-xs">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="flex-1 min-w-0 break-words leading-relaxed">{error}</span>
              </div>
            )}

            {authTab === 'visitor' ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-[#1E3A8A]">
                    <Info className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">
                        Evaluator Access (No Login or OTP Required)
                      </p>
                      <p className="text-[11px] text-[#1E40AF] mt-0.5 leading-relaxed">
                        Select any of the 4 live portals below to test full features. Manager, Team Lead, and Employee share the same Bangalore team so you can assign tasks, upload deliverables, and approve stages end-to-end.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {EVALUATOR_ROLE_CARDS.map((card) => {
                      const Icon = card.icon;
                      const isEntering = demoRoleLoading === card.role;
                      return (
                        <button
                          key={card.role}
                          type="button"
                          onClick={() => handleInstantRoleEntry(card.role)}
                          disabled={!!demoRoleLoading}
                          className={`text-left rounded-lg border p-2.5 transition-all cursor-pointer disabled:opacity-60 ${card.accentClass}`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${card.badgeClass}`}>
                              <Icon className="h-3 w-3" />
                              {card.label}
                            </span>
                            <span className="text-[10px] font-semibold text-[#2563EB]">
                              {isEntering ? 'Opening...' : 'Enter →'}
                            </span>
                          </div>
                          <p className="text-[11px] font-semibold text-[#172033] mt-1.5 truncate">
                            {card.persona}
                          </p>
                          <p className="text-[10px] text-[#64748B] line-clamp-2 mt-0.5 leading-snug">
                            {card.highlights}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <Link
                    href="/demo"
                    className="w-full h-9 rounded-md text-xs font-medium bg-[#17243A] hover:bg-[#1E293B] text-white inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Open Full-Screen 4-Role Demo Page</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center" aria-hidden="true">
                    <div className="w-full border-t border-[#E2E8F0]" />
                  </div>
                  <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                    <span className="bg-white px-2.5 text-[#94A3B8]">optional guest email verification</span>
                  </div>
                </div>

                <form onSubmit={handleVisitorOtpRequest} className="space-y-4 text-xs">
                  <div>
                    <label className="font-medium text-[#172033] block mb-1.5">
                      Full Name <span className="text-[#94A3B8] font-normal">(Optional)</span>
                    </label>
                    <div className="relative">
                      <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
                      <Input
                        type="text"
                        placeholder="e.g. Aarav Mehta"
                        className="pl-8 h-10"
                        value={visitorName}
                        onChange={(e) => setVisitorName(e.target.value)}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-medium text-[#172033] block mb-1.5">Email *</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
                      <Input
                        type="email"
                        placeholder="name@company.com"
                        className="pl-8 h-10"
                        value={visitorContact}
                        onChange={(e) => setVisitorContact(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    variant="default"
                    className="w-full h-10 gap-2 font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                    isLoading={isLoading}
                  >
                    <span>Send Visitor OTP</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </form>

                {renderGoogleAuthSection('visitor')}
              </div>
            ) : (
              <div className="space-y-4">
                <form onSubmit={handleLoginSubmit} className="space-y-4 text-xs">
                  <div>
                    <label htmlFor="work-email" className="font-medium text-[#172033] block mb-1.5">
                      Work Email *
                    </label>
                    <Input
                      id="work-email"
                      type="email"
                      autoComplete="email"
                      placeholder="name@company.com"
                      className="h-10"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="work-password" className="font-medium text-[#172033] block mb-1.5">
                      Password *
                    </label>
                    <div className="relative">
                      <Input
                        id="work-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        className="pr-10 h-10"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        onKeyUp={(e) => setCapsLockOn(e.getModifierState('CapsLock'))}
                        onKeyDown={(e) => setCapsLockOn(e.getModifierState('CapsLock'))}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] transition-colors cursor-pointer"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {capsLockOn && (
                      <p className="text-[11px] text-[#D97706] mt-1 font-medium">
                        Caps Lock is on — passwords are case-sensitive.
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <label className="inline-flex items-center gap-2 text-xs text-[#64748B] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-[#E2E8F0] text-[#2563EB] focus:ring-[#2563EB]"
                      />
                      <span>Remember me</span>
                    </label>

                    <Link
                      href="/forgot-password"
                      className="text-xs text-[#2563EB] font-medium hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>

                  <Button
                    type="submit"
                    variant="default"
                    className="w-full h-10 font-medium bg-[#2563EB] hover:bg-[#1D4ED8] text-white"
                    isLoading={isLoading}
                  >
                    Sign In
                  </Button>
                </form>

                {renderGoogleAuthSection('team')}

                <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="text-xs">
                    <p className="font-semibold text-[#172033]">Reviewing the project?</p>
                    <p className="text-[11px] text-[#64748B]">
                      Explore every module instantly without signing in.
                    </p>
                  </div>
                  <Link
                    href="/demo"
                    className="h-8 px-3 rounded-md text-xs shrink-0 inline-flex items-center justify-center gap-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium transition-colors"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>Open Live Demo</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </AuthSplitShell>
  );
}
