'use client';

import React, { useState } from 'react';
import { Eye, ArrowRight } from 'lucide-react';
import { api } from '../../services/api';
import { useAuthStore } from '../../store/useAuthStore';
import { cn } from '../../utils/cn';

interface ReviewerDemoButtonProps {
  label?: string;
  showArrow?: boolean;
  className?: string;
  onError?: (msg: string) => void;
}

export const ReviewerDemoButton: React.FC<ReviewerDemoButtonProps> = ({
  label = 'Explore Live Demo (No Login)',
  showArrow = true,
  className,
  onError,
}) => {
  const { login } = useAuthStore();
  const [loading, setLoading] = useState(false);

  const handleEnterDemo = async () => {
    if (loading) return;
    try {
      setLoading(true);
      const res: any = await api.post('/auth/reviewer-demo', {});
      if (res?.success && res?.data?.token && res?.data?.user) {
        login(res.data.token, res.data.user, '', false);
        window.location.href = '/dashboard/visitor';
      } else {
        const msg = res?.message || 'Unable to start reviewer demo session.';
        if (onError) onError(msg);
      }
    } catch (err: any) {
      const msg = err?.message || 'Unable to connect to server for live demo.';
      if (onError) onError(msg);
      else console.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleEnterDemo}
      disabled={loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed',
        className
      )}
    >
      <Eye className="h-4 w-4 shrink-0" strokeWidth={1.75} />
      <span>{loading ? 'Opening Live Demo...' : label}</span>
      {showArrow && !loading && <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={1.75} />}
    </button>
  );
};
