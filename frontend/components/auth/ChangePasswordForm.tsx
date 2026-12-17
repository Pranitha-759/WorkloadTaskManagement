'use client';

import React, { useState } from 'react';
import { Eye, EyeOff, Lock, CheckCircle2, Circle, AlertCircle, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { evaluateStrongPassword } from '../../utils/passwordPolicy';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Dialog, DialogHeader, DialogTitle, DialogDescription } from '../ui/dialog';

interface ChangePasswordFormProps {
  initialCurrentPassword?: string;
  forced?: boolean;
  onSuccess?: (updatedUser: any) => void;
  onCancel?: () => void;
}

export const ChangePasswordForm: React.FC<ChangePasswordFormProps> = ({
  initialCurrentPassword = '',
  forced = false,
  onSuccess,
  onCancel,
}) => {
  const { setUser } = useAuthStore();
  const [currentPassword, setCurrentPassword] = useState(initialCurrentPassword);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = evaluateStrongPassword(newPassword);
  const differentFromCurrent = !currentPassword || newPassword !== currentPassword;
  const passwordsMatch = confirmPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit = strength.isStrong && differentFromCurrent && passwordsMatch && currentPassword.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!currentPassword.trim()) {
      setError('Please enter your current or temporary password.');
      return;
    }
    if (!strength.isStrong) {
      setError('Please satisfy all strong password requirements.');
      return;
    }
    if (newPassword === currentPassword) {
      setError('Your new password must be different from your temporary password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res: any = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });

      if (res.success && res.data?.user) {
        setUser(res.data.user);
        onSuccess?.(res.data.user);
      } else {
        setError(res.message || 'Could not update password');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to update password');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-xs">
      {forced && (
        <div className="p-3 rounded-md bg-blue-50 border border-blue-200 text-[#172033] flex items-start gap-2.5">
          <ShieldCheck className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-xs text-[#172033]">First-Time Password Setup Required</p>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              For security, please replace your temporary password with a personal strong password before continuing.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 p-2.5 bg-red-50 border border-red-200 text-[#DC2626] rounded-md">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!initialCurrentPassword && (
        <div>
          <label className="font-medium text-[#172033] block mb-1">
            {forced ? 'Temporary Password (from Email) *' : 'Current Password *'}
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
            <Input
              type={showCurrent ? 'text' : 'password'}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              className="pl-8 pr-9"
              required
            />
            <button
              type="button"
              onClick={() => setShowCurrent((s) => !s)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#172033]"
              aria-label="Toggle current password visibility"
            >
              {showCurrent ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="font-medium text-[#172033]">New Strong Password *</label>
          {newPassword && (
            <span
              className={`text-[11px] font-semibold ${
                strength.isStrong
                  ? 'text-[#16A34A]'
                  : strength.passedCount >= 4
                  ? 'text-[#2563EB]'
                  : 'text-[#D97706]'
              }`}
            >
              Strength: {strength.label}
            </span>
          )}
        </div>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
          <Input
            type={showNew ? 'text' : 'password'}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Create a strong password"
            className="pl-8 pr-9"
            required
          />
          <button
            type="button"
            onClick={() => setShowNew((s) => !s)}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#172033]"
            aria-label="Toggle new password visibility"
          >
            {showNew ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          </button>
        </div>

        {/* Strength bar */}
        <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-200 ${strength.barColor}`}
            style={{ width: `${newPassword ? strength.barPercent : 0}%` }}
          />
        </div>

        {/* Checklist */}
        <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2.5 rounded-md bg-[#F5F7FA] border border-[#E2E8F0]">
          {strength.checks.map((c) => (
            <div key={c.id} className="flex items-center gap-1.5 text-[11px]">
              {c.passed ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] shrink-0" />
              ) : (
                <Circle className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" />
              )}
              <span className={c.passed ? 'text-[#172033] font-medium' : 'text-[#64748B]'}>{c.label}</span>
            </div>
          ))}
          <div className="flex items-center gap-1.5 text-[11px]">
            {newPassword && differentFromCurrent ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A] shrink-0" />
            ) : (
              <Circle className="h-3.5 w-3.5 text-[#94A3B8] shrink-0" />
            )}
            <span className={newPassword && differentFromCurrent ? 'text-[#172033] font-medium' : 'text-[#64748B]'}>
              Different from current
            </span>
          </div>
        </div>
      </div>

      <div>
        <label className="font-medium text-[#172033] block mb-1">Confirm New Password *</label>
        <div className="relative">
          <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#94A3B8]" />
          <Input
            type={showNew ? 'text' : 'password'}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter your new password"
            className="pl-8"
            required
          />
        </div>
        {confirmPassword && !passwordsMatch && (
          <p className="text-[11px] text-[#DC2626] mt-1">Passwords do not match.</p>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 pt-2">
        {!forced && onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          variant="default"
          disabled={!canSubmit || isSubmitting}
          isLoading={isSubmitting}
          className={forced ? 'w-full' : ''}
        >
          {forced ? 'Save Strong Password & Continue' : 'Update Password'}
        </Button>
      </div>
    </form>
  );
};

interface ChangePasswordDialogProps {
  open: boolean;
  forced?: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (updatedUser: any) => void;
}

export const ChangePasswordDialog: React.FC<ChangePasswordDialogProps> = ({
  open,
  forced = false,
  onOpenChange,
  onSuccess,
}) => {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (forced && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogHeader>
        <DialogTitle>{forced ? 'Create New Strong Password' : 'Change Password'}</DialogTitle>
        <DialogDescription>
          {forced
            ? 'Replace your temporary email credentials with a secure personal password.'
            : 'Update your account password using WorkSphere strong password rules.'}
        </DialogDescription>
      </DialogHeader>
      <div className="pt-3">
        <ChangePasswordForm
          forced={forced}
          onSuccess={(u) => {
            onSuccess?.(u);
            onOpenChange(false);
          }}
          onCancel={forced ? undefined : () => onOpenChange(false)}
        />
      </div>
    </Dialog>
  );
};
