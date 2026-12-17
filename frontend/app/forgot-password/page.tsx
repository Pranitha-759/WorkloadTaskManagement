'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Mail, CheckCircle, AlertCircle } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { api } from '../../services/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      const res: any = await api.post('/auth/forgot-password', { email: email.trim() });
      if (res?.success) {
        setIsSubmitted(true);
      } else {
        setError(res?.message || 'Unable to send password reset email.');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to send password reset email. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthSplitShell>
      <div className="space-y-6 ws-fade-rise">
        <div className="space-y-1.5">
          <h2 className="text-[24px] font-bold tracking-tight text-[#172033]">
            Reset Password
          </h2>
          <p className="text-[13px] text-[#64748B] leading-relaxed">
            Enter your WorkSphere email address to receive a password reset link.
          </p>
        </div>

        {isSubmitted ? (
          <div className="p-5 rounded-md border border-[#E2E8F0] bg-[#F6F8FB] text-center space-y-3">
            <CheckCircle className="h-9 w-9 text-[#16A34A] mx-auto" />
            <h3 className="font-semibold text-[#172033] text-sm">Check your inbox</h3>
            <p className="text-xs text-[#64748B] leading-relaxed">
              If an active account exists for{' '}
              <span className="font-semibold text-[#172033]">{email.trim()}</span>, a password reset
              link valid for 15 minutes has been sent.
            </p>
            <div className="pt-2 space-y-2">
              <Button href="/login" variant="teal" size="sm" className="w-full h-9">
                Return to Sign In
              </Button>
              <button
                type="button"
                onClick={() => {
                  setIsSubmitted(false);
                  setError(null);
                }}
                className="text-xs text-[#2563EB] hover:underline font-medium cursor-pointer"
              >
                Try another email address
              </button>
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
              <label htmlFor="reset-email" className="font-medium text-[#172033] block mb-1.5">
                Work Email *
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
                <Input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="pl-8 h-10"
                  required
                />
              </div>
            </div>

            <Button type="submit" variant="teal" className="w-full h-10 font-medium" isLoading={isLoading}>
              Send Reset Link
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
