'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { Home, Wallet, LayoutGrid, Award, Plus, Dumbbell } from 'lucide-react';
import { appNavigate } from '@/lib/utils';
import { createTransaction } from '@/lib/api';
import { soundFX } from '@/lib/soundFx';
import { KoraMoneyNav } from './KoraMoneyNav';
import toast from 'react-hot-toast';

const ManualEntryForm = dynamic(
  () => import('./ManualEntryForm').then((m) => m.ManualEntryForm),
  { ssr: false }
);

const MONEY_PATHS = ['/money', '/transactions', '/budget', '/bills', '/goals', '/splits', '/debts', '/analytics', '/upload'];

export function BottomNav() {
  const pathname = usePathname() || '/';
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [quickInitialData, setQuickInitialData] = useState<any>(undefined);
  const [goals, setGoals] = useState<string[]>(['money', 'health', 'focus', 'wellness']);

  // Keep BottomNav tabs synced strictly with user's profile (including conditional Workout tab)
  const [workoutsEnabled, setWorkoutsEnabled] = useState(false);

  useEffect(() => {
    const readPrefs = () => {
      try {
        const raw = localStorage.getItem('kora_goals');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) setGoals(parsed);
        }
        setWorkoutsEnabled(localStorage.getItem('kora_workouts_enabled') === '1');
      } catch {}
    };
    readPrefs();
    window.addEventListener('kora_profile_updated', readPrefs);
    return () => window.removeEventListener('kora_profile_updated', readPrefs);
  }, []);

  useEffect(() => {
    const handleOpenAdd = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (detail?.amount) {
        setQuickInitialData({
          amount: detail.amount,
          merchant: Number(detail.amount) <= 25 ? 'Snacks' : '',
          category: Number(detail.amount) <= 25 ? 'Food' : '',
          type: 'debit',
        });
      } else {
        setQuickInitialData(undefined);
      }
      setIsAddExpenseOpen(true);
    };
    window.addEventListener('lumina_open_add_expense', handleOpenAdd);
    return () => window.removeEventListener('lumina_open_add_expense', handleOpenAdd);
  }, []);

  const handleCreateTransaction = async (data: any) => {
    try {
      await createTransaction(data);
      soundFX.playChaChing();
      toast.success('Expense saved');
      setIsAddExpenseOpen(false);
    } catch (err: any) {
      toast.error(err?.message || 'Could not save expense');
    }
  };

  const navItems = useMemo(() => {
    const items = [
      { id: 'home', name: 'Home', href: '/kora/', icon: Home, activeColor: '#7A543B' },
      { id: 'money', name: 'Money', href: '/money/', icon: Wallet, activeColor: '#2A6B4F' },
    ];
    if (workoutsEnabled) {
      items.push({ id: 'workout', name: 'Workout', href: '/life/workout/', icon: Dumbbell, activeColor: '#1D7A5F' });
    }
    items.push(
      { id: 'life', name: 'Life', href: '/life/', icon: LayoutGrid, activeColor: '#7A543B' },
      { id: 'grow', name: 'Grow', href: '/play/', icon: Award, activeColor: '#7A543B' }
    );
    return items;
  }, [workoutsEnabled]);

  const cleanPath = pathname.replace(/^\/+/, '').replace(/\/+$/, '').replace(/(^|\/)index\.html$/, '');
  const normalizedPath = cleanPath ? `/${cleanPath}` : '/';
  const isMoneyRoute = MONEY_PATHS.some((p) => normalizedPath.startsWith(p));

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isMoneyRoute) document.documentElement.setAttribute('data-kora-money', 'true');
    else document.documentElement.removeAttribute('data-kora-money');
    return () => { document.documentElement.removeAttribute('data-kora-money'); };
  }, [isMoneyRoute]);

  let activeId = 'home';
  if (normalizedPath === '/' || normalizedPath.startsWith('/kora') || normalizedPath.startsWith('/account') || normalizedPath.startsWith('/chat')) activeId = 'home';
  else if (isMoneyRoute) activeId = 'money';
  else if (workoutsEnabled && normalizedPath.startsWith('/life/workout')) activeId = 'workout';
  else if (normalizedPath.startsWith('/life')) activeId = 'life';
  else if (normalizedPath.startsWith('/play')) activeId = 'grow';

  const activeIndex = Math.max(0, navItems.findIndex((i) => i.id === activeId));
  const tabWidthPct = 100 / navItems.length;

  const handleTabClick = useCallback((e: React.MouseEvent, href: string) => {
    e.preventDefault();
    appNavigate(href);
  }, []);

  return (
    <>
      {isMoneyRoute && (
        <div className="fixed top-0 left-0 right-0 z-40 max-w-md mx-auto">
          <KoraMoneyNav />
        </div>
      )}

      {isMoneyRoute && !normalizedPath.startsWith('/goals') && (
        <button
          type="button"
          onClick={() => { setQuickInitialData(undefined); setIsAddExpenseOpen(true); }}
          className="fixed bottom-24 z-40 w-12 h-12 rounded-2xl bg-[#2A6B4F] text-white shadow-md flex items-center justify-center active:scale-95 transition-transform"
          style={{ right: 'max(1.25rem, calc(50% - 208px))' }}
          aria-label="Add Expense"
        >
          <Plus className="w-6 h-6" strokeWidth={2.5} />
        </button>
      )}

      <nav className="fixed bottom-0 left-0 right-0 z-50 px-3 sm:px-4 pointer-events-none flex justify-center pb-2 safe-pb">
        <div className="glass-radio-group w-full max-w-md relative pointer-events-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeId;
            return (
              <a
                key={item.id}
                href={item.href}
                onClick={(e) => handleTabClick(e, item.href)}
                className="flex-1 flex flex-col items-center justify-center text-[11px] p-2 cursor-pointer relative z-10 h-16 select-none touch-manipulation transition-colors"
                style={{
                  color: isActive ? item.activeColor : '#947B68',
                  fontWeight: isActive ? 700 : 500,
                }}
              >
                <Icon className="w-5 h-5 mb-1" strokeWidth={isActive ? 2.4 : 1.9} />
                <span>{item.name}</span>
              </a>
            );
          })}
          <div
            className="glass-glider pointer-events-none"
            style={{
              width: `${tabWidthPct}%`,
              transform: `translateX(${activeIndex * 100}%)`,
              backgroundColor: activeId === 'money' || activeId === 'workout' ? '#E3F0E8' : '#F3EAE0',
              border: activeId === 'money' || activeId === 'workout' ? '1px solid #C2DEC9' : '1px solid #E3D2C0',
            }}
          />
        </div>
      </nav>

      {isAddExpenseOpen && (
        <ManualEntryForm
          isOpen={isAddExpenseOpen}
          initialData={quickInitialData}
          onClose={() => { setIsAddExpenseOpen(false); setQuickInitialData(undefined); }}
          onSubmit={handleCreateTransaction}
        />
      )}
    </>
  );
}
