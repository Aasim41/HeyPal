'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { appNavigate } from '@/lib/utils';

// Strictly Home (Overview) and Expenses History for Money tab
const MONEY_LINKS = [
  { label: 'Overview', path: '/', href: '/' },
  { label: 'Expenses', path: '/transactions', href: '/transactions/' },
];

export function KoraMoneyNav() {
  const pathname = usePathname() || '/';
  const clean = pathname.replace(/^\/+/, '').replace(/\/+$/, '').replace(/(^|\/)index\.html$/, '');
  const normalized = clean ? `/${clean}` : '/';

  return (
    <div className="sticky top-0 z-30 bg-[#E5F1EA] border-b border-[#C5DEC9] safe-pt">
      <div className="grid grid-cols-2 gap-2 px-4 py-2" data-no-swipe>
        {MONEY_LINKS.map((item) => {
          const active = item.path === '/' ? normalized === '/' : normalized.startsWith(item.path);
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => {
                if (!active) appNavigate(item.href);
              }}
              className={`py-2 rounded-full text-xs font-bold transition-colors ${
                active
                  ? 'bg-[#2A6B4F] text-white'
                  : 'bg-white text-[#2A6B4F] border border-[#C5DEC9]'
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
