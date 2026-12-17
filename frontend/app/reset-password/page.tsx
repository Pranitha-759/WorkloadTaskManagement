'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Eye, EyeOff, CheckCircle, CheckCircle2, Circle, AlertCircle } from 'lucide-react';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { api } from '../../services/api';
import { evaluateStrongPassword } from '../../utils/passwordPolicy';

export default function ResetPasswordPage() {
  const [token, setToken] = useState<string>('');
  const [tokenChecked, setTokenChecked] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    setToken((params.get('token') || '').trim());
    setTokenChecked(true);
  }, []);

  const strength = evaluateStrongPassword(newPassword);
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit = Boolean(token) && strength.isStrong && passwordsMatch;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError('Invalid or missing reset token. Please request a new reset link.');
      return;
    }
    if (!strength.isStrong) {
      setError('Please satisfy all strong password requirements.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res: any = await api.post('/auth/reset-password', {
        token,
        newPassword,
      });

      if (res?.success) {
        setIsSuccess(true);
      } else {
        setError(res?.message || 'Unable to reset password.');
      }
    } catch (err: any) {
      setError(err?.message || 'Reset link is invalid or has expired.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthSplitShell>
      <div className="space-y-6 ws-fade-rise">
        <div className="space-y-1.5">
          <h2 className="text-[24px] font-bold tracking-tight text-[#172033]">
            Create New Password
          </h2>
          <p className="text-[13px] text-[#64748B] leading-relaxed">
            Choose a strong password for your WorkSphere account.
          </p>
        </div>

        {isSuccess ? (
          <div className="p-5 rounded-md border border-[#E2E8F0] bg-[#F6F8FB] text-center space-y-3">
            <CheckCircle className="h-9 w-9 text-[#16A34A] mx-auto" />
            <h3 className="font-semibold text-[#172033] text-sm">Password Reset Complete</h3>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Your WorkSphere password has been updated. You can now sign in with your new
              password.
            </p>
            <div className="pt-2">
              <Button href="/login" variant="teal" size="sm" className="w-full h-9">
                Go to Sign In
              </Button>
            </div>
          </div>
        ) : tokenChecked && !token ? (
          <div className="p-5 rounded-md border border-red-200 bg-red-50 text-center space-y-3">
            <AlertCircle className="h-8 w-8 text-[#DC2626] mx-auto" />
            <h3 className="font-semibold text-[#172033] text-sm">Invalid Reset Link</h3>
            <p className="text-xs text-[#64748B] leading-relaxed">
              This password reset link is missing or malformed. Please request a fresh link.
            </p>
            <div className="pt-2">
              <Button href="/forgot-password" variant="teal" size="sm" className="w-full h-9">
                Request New Reset Link
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {error && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 text-[#DC2626] rounded-md text-xs">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="flex-1 min-w-0 break-words leading-relaxed">{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="new-password" className="font-medium text-[#172033] block mb-1.5">
                New Password *
              </label>
              <div className="relative">
                <Input
                  id="new-password"
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Create strong password"
                  className="pr-10 h-10"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNew((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] cursor-pointer"
                  aria-label={showNew ? 'Hide password' : 'Show password'}
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {newPassword.length > 0 && (
              <div className="p-3 rounded-md bg-[#F6F8FB] border border-[#E2E8F0] space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#64748B] font-medium">Password strength</span>
                  <span
                    className={`font-semibold ${
                      strength.isStrong
                        ? 'text-[#16A34A]'
                        : strength.passedCount >= 3
                        ? 'text-[#2563EB]'
                        : 'text-[#D97706]'
                    }`}
                  >
                    {strength.label}
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${strength.barColor}`}
                    style={{ width: `${strength.barPercent}%` }}
                  />
                </div>
                <ul className="grid grid-cols-1 gap-1 pt-1">
                  {strength.checks.map((rule) => (
                    <li
                      key={rule.id}
                      className={`flex items-center gap-1.5 text-[11px] ${
                        rule.passed ? 'text-[#16A34A]' : 'text-[#64748B]'
                      }`}
                    >
                      {rule.passed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]" />
                      )}
                      <span>{rule.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label htmlFor="confirm-password" className="font-medium text-[#172033] block mb-1.5">
                Confirm New Password *
              </label>
              <div className="relative">
                <Input
                  id="confirm-password"
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  placeholder="Re-enter your new password"
                  className="pr-10 h-10"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#172033] cursor-pointer"
                  aria-label={showConfirm ? 'Hide password' : 'Show password'}
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {confirmPassword.length > 0 && !passwordsMatch && (
                <p className="text-[11px] text-[#DC2626] mt-1">Passwords do not match.</p>
              )}
            </div>

            <Button
              type="submit"
              variant="teal"
              className="w-full h-10 font-medium"
              isLoading={isSubmitting}
              disabled={!canSubmit}
            >
              Update Password
            </Button>

            <p className="text-center text-xs text-[#64748B] pt-1">
              Remembered your password?{' '}
              <Link href="/login" className="text-[#2563EB] font-medium hover:underline">
                Back to Sign In
              </Link>
            </p>
          </form>
        )}
      </div>
    </AuthSplitShell>
  );
}
