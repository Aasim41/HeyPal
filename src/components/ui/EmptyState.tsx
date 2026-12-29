'use client';

import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'coffee' | 'sage';
}

/**
 * Reusable flat solid-color empty state with clear messaging and an optional CTA.
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  tone = 'sage',
}: EmptyStateProps) {
  const iconWrap =
    tone === 'sage'
      ? 'bg-[#E8F3EC] border-[#C6DFCF] text-[#2A6B4F]'
      : 'bg-[#F4ECE3] border-[#E2D1BF] text-[#7A543B]';
  const btn =
    tone === 'sage'
      ? 'bg-[#2A6B4F] text-white'
      : 'bg-[#7A543B] text-white';

  return (
    <div className="py-6 px-4 text-center space-y-2.5">
      <div className={`w-11 h-11 mx-auto rounded-2xl border flex items-center justify-center ${iconWrap}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-bold text-[#2E1F18]">{title}</p>
        <p className="text-xs text-[#7A6150] max-w-[240px] mx-auto leading-relaxed">
          {description}
        </p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className={`mt-1 inline-flex items-center justify-center px-4 py-2 rounded-xl text-xs font-bold active:scale-[0.98] transition-transform ${btn}`}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
