'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { appNavigate } from '@/lib/utils';

// Streamlined Money navigation (Budget & Bills live inside Overview)
const MONEY_LINKS = [
  { label: 'Overview', path: '/', href: '/' },
  { label: 'Expenses', path: '/transactions', href: '/transactions/' },
  { label: 'Goals', path: '/goals', href: '/goals/' },
  { label: 'Splits', path: '/splits', href: '/splits/' },
  { label: 'Trends', path: '/analytics', href: '/analytics/' },
];

export function KoraMoneyNav() {
  const pathname = usePathname() || '/';
  const clean = pathname.replace(/^\/+/, '').replace(/\/+$/, '').replace(/(^|\/)index\.html$/, '');
  const normalized = clean ? `/${clean}` : '/';

  return (
    <div className="sticky top-0 z-30 bg-[#F1F7F3] border-b border-[#CFE3D6] safe-pt">
      <div className="flex items-center gap-2 px-3 py-2.5 overflow-x-auto no-scrollbar" data-no-swipe>
        {MONEY_LINKS.map((item) => {
          const active = item.path === '/' ? normalized === '/' : normalized.startsWith(item.path);
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => {
                if (!active) appNavigate(item.href);
              }}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#2A6B4F] text-white'
                  : 'bg-white text-[#2A6B4F] border border-[#CFE3D6]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
