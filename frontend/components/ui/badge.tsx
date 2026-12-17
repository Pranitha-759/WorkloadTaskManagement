import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../utils/cn';

const badgeVariants = cva(
  'inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium transition-colors focus:outline-none',
  {
    variants: {
      variant: {
        default: 'border-[#17243A] bg-[#17243A] text-white',
        secondary: 'border-[#E2E8F0] bg-[#F5F7FA] text-[#172033]',
        accent: 'border-blue-200 bg-blue-50 text-[#2563EB]',
        success: 'border-emerald-200 bg-emerald-50 text-[#16A34A]',
        warning: 'border-amber-200 bg-amber-50 text-[#D97706]',
        danger: 'border-red-200 bg-red-50 text-[#DC2626]',
        outline: 'border-[#E2E8F0] bg-white text-[#64748B]',
        underutilized: 'border-emerald-200 bg-emerald-50 text-[#16A34A]',
        balanced: 'border-blue-200 bg-blue-50 text-[#2563EB]',
        near_capacity: 'border-amber-200 bg-amber-50 text-[#D97706]',
        overloaded: 'border-red-200 bg-red-50 text-[#DC2626]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };

