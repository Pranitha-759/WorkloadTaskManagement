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
        default: 'bg-[#1E3A8A] text-white hover:bg-[#172554] shadow-[0_1px_2px_rgba(23,36,58,0.16)]',
        leaf: 'bg-[#65A30D] text-white hover:bg-[#4D7C0F] shadow-[0_1px_2px_rgba(23,36,58,0.12)]',
        success: 'bg-[#16A34A] text-white hover:bg-[#15803D] shadow-[0_1px_2px_rgba(23,36,58,0.12)]',
        teal: 'bg-[#0D9488] text-white hover:bg-[#0F766E] shadow-[0_1px_2px_rgba(23,36,58,0.12)]',
        sky: 'bg-[#0284C7] text-white hover:bg-[#0369A1] shadow-[0_1px_2px_rgba(23,36,58,0.12)]',
        amber: 'bg-[#D97706] text-white hover:bg-[#B45309] shadow-[0_1px_2px_rgba(23,36,58,0.12)]',
        lavender: 'bg-[#6D28D9] text-white hover:bg-[#5B21B6] shadow-[0_1px_2px_rgba(23,36,58,0.12)]',
        accent: 'bg-[#0D9488] text-white hover:bg-[#0F766E] shadow-[0_1px_2px_rgba(23,36,58,0.12)]',
        secondary: 'bg-[#334155] text-white hover:bg-[#1E293B] shadow-[0_1px_2px_rgba(23,36,58,0.12)]',
        outline: 'border border-[#E2E8F0] bg-white hover:border-slate-300 hover:bg-[#F5F7FA] text-[#172033]',
        ghost: 'hover:bg-slate-100 text-[#64748B] hover:text-[#172033]',
        danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C] shadow-[0_1px_2px_rgba(23,36,58,0.12)]',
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

