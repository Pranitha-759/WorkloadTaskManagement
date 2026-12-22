'use client';

import React, { useState, useEffect } from 'react';
import { cn } from '../../utils/cn';

interface UserAvatarProps {
  src?: string | null;
  name?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const TONES = [
  'bg-slate-200 text-slate-700',
  'bg-blue-50 text-blue-800 border-blue-200',
  'bg-emerald-50 text-emerald-800 border-emerald-200',
  'bg-amber-50 text-amber-800 border-amber-200',
  'bg-teal-50 text-teal-800 border-teal-200',
];

const INDIAN_FEMALE_AVATARS = [
  '/avatars/indian-f1.jpg',
  '/avatars/indian-f2.jpg',
  '/avatars/indian-f3.jpg',
  '/avatars/indian-f4.jpg',
  '/avatars/indian-f5.jpg',
];

const INDIAN_MALE_AVATARS = [
  '/avatars/indian-m1.jpg',
  '/avatars/indian-m2.jpg',
  '/avatars/indian-m3.jpg',
  '/avatars/indian-m4.jpg',
  '/avatars/indian-m5.jpg',
];

const FEMALE_FIRST_NAMES = new Set([
  'pranitha',
  'pragathi',
  'monalisa',
  'bhavya',
  'mahitha',
  'neha',
  'shradda',
  'shraddha',
  'khushi',
  'varshitha',
  'amulya',
  'keerthana',
  'aishwarya',
  'anjali',
  'divya',
  'diya',
  'harshitha',
  'tejaswini',
  'sowmya',
  'lakshmi',
  'meenakshi',
  'meera',
  'sravani',
  'sindhu',
  'pavani',
  'sahithi',
  'swathi',
  'shravya',
  'sandhya',
  'lasya',
  'anusha',
  'sushmitha',
  'vyshnavi',
  'vaishnavi',
  'ramya',
  'saripudi',
]);

function getInitials(name?: string): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0][0]?.toUpperCase() || 'U';
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

function getToneIndex(name?: string): number {
  if (!name) return 0;
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return Math.abs(hash) % TONES.length;
}

function resolveIndianAvatar(src?: string | null, name?: string): string | null {
  // Replace legacy external stock/placeholder Unsplash URLs or missing avatars with Indian portraits
  if (src && !src.includes('images.unsplash.com')) {
    return src;
  }
  if (!name) return null;
  const trimmed = name.trim();
  if (!trimmed) return null;
  const first = trimmed.toLowerCase().split(/\s+/)[0] || '';
  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) {
    hash = trimmed.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash);
  const isFemale =
    FEMALE_FIRST_NAMES.has(first) ||
    (/[ai]$/i.test(first) && !/(srinivas|nithin|nitish|mohith|sai|aditya|vamsi|karthikeya|venkatesh|chaitanya|goutham|harshavardhan|pavan|kiran|karthik|manoj|naveen|praveen|rakesh|raghavendra|tarun|siddharth|surya|hemanth|aravind|abhinav|lokesh|danish|sharma|verma)$/i.test(first));
  const pool = isFemale ? INDIAN_FEMALE_AVATARS : INDIAN_MALE_AVATARS;
  return pool[idx % pool.length];
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  src,
  name,
  size = 'sm',
  className,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const effectiveSrc = resolveIndianAvatar(src, name);

  useEffect(() => {
    setImgFailed(false);
  }, [effectiveSrc]);

  const sizeClasses =
    size === 'xs'
      ? 'h-5 w-5 text-[9px]'
      : size === 'md'
      ? 'h-9 w-9 text-xs'
      : 'h-7 w-7 text-[10px]';

  const tone = TONES[getToneIndex(name)];

  return (
    <div
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border border-slate-200 font-semibold overflow-hidden select-none',
        sizeClasses,
        (!effectiveSrc || imgFailed) && tone,
        className
      )}
    >
      {effectiveSrc && !imgFailed ? (
        <img
          src={effectiveSrc}
          alt={name || 'User'}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
    </div>
  );
};
