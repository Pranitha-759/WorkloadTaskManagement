'use client';

import * as React from 'react';
import Link from 'next/link';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../utils/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-md text-[13px] font-medium transition-[background-color,border-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FB923C]/40 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.99] cursor-pointer',
  {
    variants: {
      variant: {
        default: 'ws-btn-light-orange bg-[#FFEDD5] text-[#9A3412] border border-[#FDBA74] hover:bg-[#FED7AA] hover:border-[#FB923C] shadow-[0_1px_2px_rgba(154,52,18,0.08)]',
        success: 'ws-btn-sage bg-[#DCFCE7] text-[#166534] border border-[#86EFAC] hover:bg-[#BBF7D0] hover:border-[#4ADE80] shadow-[0_1px_2px_rgba(22,101,52,0.08)]',
        teal: 'ws-btn-eucalyptus bg-[#CCFBF1] text-[#115E59] border border-[#5EEAD4] hover:bg-[#99F6E4] hover:border-[#2DD4BF] shadow-[0_1px_2px_rgba(17,94,89,0.08)]',
        sky: 'ws-btn-sky bg-[#E0F2FE] text-[#075985] border border-[#7DD3FC] hover:bg-[#BAE6FD] hover:border-[#38BDF8] shadow-[0_1px_2px_rgba(7,89,133,0.08)]',
        amber: 'ws-btn-sand bg-[#FEF3C7] text-[#92400E] border border-[#FCD34D] hover:bg-[#FDE68A] hover:border-[#F59E0B] shadow-[0_1px_2px_rgba(146,64,14,0.08)]',
        lavender: 'ws-btn-lavender bg-[#EDE9FE] text-[#5B21B6] border border-[#C4B5FD] hover:bg-[#DDD6FE] hover:border-[#A78BFA] shadow-[0_1px_2px_rgba(91,33,182,0.08)]',
        accent: 'ws-btn-eucalyptus bg-[#CCFBF1] text-[#115E59] border border-[#5EEAD4] hover:bg-[#99F6E4] hover:border-[#2DD4BF] shadow-[0_1px_2px_rgba(17,94,89,0.08)]',
        secondary: 'ws-btn-stone border border-[#CBD5E1] bg-[#F1F5F9] text-[#334155] hover:bg-[#E2E8F0]',
        outline: 'border border-[#E2E8F0] bg-white hover:border-slate-300 hover:bg-[#F5F7FA] text-[#172033]',
        ghost: 'hover:bg-slate-100 text-[#64748B] hover:text-[#172033]',
        danger: 'ws-btn-coral bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] hover:bg-[#FECACA] hover:border-[#F87171] shadow-[0_1px_2px_rgba(153,27,27,0.08)]',
        link: 'text-[#2563EB] hover:text-[#1D4ED8] underline-offset-4 hover:underline p-0 h-auto',
      },
      size: {
        default: 'h-9 py-1.5 px-3.5',
        sm: 'h-8 px-3 text-xs',
        lg: 'h-10 px-5 text-sm',
        icon: 'h-8 w-8',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
  href?: string;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading, children, disabled, href, onClick, ...props }, ref) => {
    if (href) {
      return (
        <Link
          href={href}
          prefetch
          className={cn(buttonVariants({ variant, size, className }))}
        >
          {children}
        </Link>
      );
    }

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      // If nested inside an anchor, trigger link navigation
      const anchor = (e.currentTarget as HTMLElement).closest('a');
      if (anchor && anchor.href && !e.defaultPrevented) {
        anchor.click();
      }
      onClick?.(e);
    };

    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || isLoading}
        onClick={handleClick}
        {...props}
      >
        {isLoading && (
          <svg
            className="animate-spin -ml-1 mr-2 h-4 w-4 text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            ></circle>
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            ></path>
          </svg>
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };

