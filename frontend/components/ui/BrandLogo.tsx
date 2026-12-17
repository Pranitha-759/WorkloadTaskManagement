import React from 'react';
import { cn } from '../../utils/cn';

/**
 * WorkSphere Brand Logo & Lockup Guidelines:
 * - Use `BrandLockup` (PW emblem + "WorkSphere" + "Workforce Operations") in sidebar, top headers, and auth cards.
 * - Use compact `BrandLogo` in collapsed navigation, footers, and tight mobile controls.
 * - Preserves /pw-logo.png natural aspect ratio via `object-contain` without distortion or glowing effects.
 */

export type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg';
export type BrandSurface = 'light' | 'dark';

interface BrandLogoProps {
  size?: BrandLogoSize;
  surface?: BrandSurface;
  className?: string;
}

const FRAME_SIZE_CLASSES: Record<BrandLogoSize, string> = {
  xs: 'h-7 w-7',
  sm: 'h-9 w-9',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'sm',
  surface = 'light',
  className,
}) => {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden bg-white select-none',
        surface === 'dark'
          ? 'ring-2 ring-white/25'
          : 'ring-1 ring-[#E2E8F0]',
        FRAME_SIZE_CLASSES[size],
        className
      )}
    >
      <img
        src="/pw-logo.png"
        alt="WorkSphere PW Logo"
        className="h-full w-full object-contain scale-[1.04]"
        draggable={false}
      />
    </span>
  );
};

interface BrandLockupProps {
  size?: BrandLogoSize;
  surface?: BrandSurface;
  showTagline?: boolean;
  align?: 'left' | 'center';
  className?: string;
}

const TITLE_SIZE_CLASSES: Record<BrandLogoSize, string> = {
  xs: 'text-[16px]',
  sm: 'text-[18px]',
  md: 'text-[20px]',
  lg: 'text-[22px]',
};

const TAGLINE_SIZE_CLASSES: Record<BrandLogoSize, string> = {
  xs: 'text-[11px]',
  sm: 'text-[11px]',
  md: 'text-[11.5px]',
  lg: 'text-xs',
};

export const BrandLockup: React.FC<BrandLockupProps> = ({
  size = 'sm',
  surface = 'light',
  showTagline = true,
  align = 'left',
  className,
}) => {
  const gapClass = size === 'lg' ? 'gap-3' : 'gap-2.5';

  return (
    <span className={cn('inline-flex items-center min-w-0', gapClass, className)}>
      <BrandLogo size={size} surface={surface} />
      <span
        className={cn(
          'flex flex-col leading-tight min-w-0',
          align === 'center' ? 'items-center text-center' : 'items-start text-left'
        )}
      >
        <span
          className={cn(
            'font-bold tracking-tight truncate',
            TITLE_SIZE_CLASSES[size],
            surface === 'dark' ? 'text-white' : 'text-[#17243A]'
          )}
        >
          WorkSphere
        </span>
        {showTagline && (
          <span
            className={cn(
              'font-medium leading-tight truncate mt-0.5',
              TAGLINE_SIZE_CLASSES[size],
              surface === 'dark' ? 'text-blue-200/90' : 'text-[#64748B]'
            )}
          >
            Workforce Operations
          </span>
        )}
      </span>
    </span>
  );
};
