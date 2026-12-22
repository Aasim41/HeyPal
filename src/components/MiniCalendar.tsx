'use client';

import { memo, useState, useEffect, useRef, useMemo } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { cn, formatCurrency, getCategoryColor } from '@/lib/utils';

const CAL_MONTH_YEAR_FMT = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const CAL_SHORT_MONTH_FMT = new Intl.DateTimeFormat('en-US', { month: 'short' });
import { SubscriptionLogo } from '@/components/SubscriptionLogo';
import { soundFX } from '@/lib/soundFx';
import {
  Plus,
  Trash2,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface CalendarTransaction {
  date: string;
  amount: number;
  category: string;
  type?: 'debit' | 'credit';
  merchant_clean?: string;
}

interface MiniCalendarProps {
  subscriptions?: Array<{
    id?: string;
    merchant: string;
    amount: number;
    billing_day: number;
    category?: string;
  }>;
  transactions?: CalendarTransaction[];
  onAddSubscription?: () => void;
  onDeleteSubscription?: (id: string) => void;
}

export const MiniCalendar = memo(function MiniCalendar({
  subscriptions = [],
  transactions = [],
  onAddSubscription,
  onDeleteSubscription,
}: MiniCalendarProps) {
  const calendarRef = useRef<HTMLDivElement>(null);
  const [todayDate, setTodayDate] = useState(() => new Date());
  const [viewMonthOffset, setViewMonthOffset] = useState(0);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  useEffect(() => {
    const syncDateIfChanged = () => {
      const now = new Date();
      setTodayDate(prev => {
        if (
          prev.getFullYear() !== now.getFullYear() ||
          prev.getMonth() !== now.getMonth() ||
          prev.getDate() !== now.getDate()
        ) {
          return now;
        }
        return prev;
      });
    };

    let midnightTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleMidnightSync = () => {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      midnightTimer = setTimeout(() => {
        setTodayDate(new Date());
        scheduleMidnightSync();
      }, Math.max(1000, nextMidnight.getTime() - now.getTime()));
    };
    scheduleMidnightSync();

    window.addEventListener('focus', syncDateIfChanged);
    document.addEventListener('visibilitychange', syncDateIfChanged);

    return () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      window.removeEventListener('focus', syncDateIfChanged);
      document.removeEventListener('visibilitychange', syncDateIfChanged);
    };
  }, []);

  const displayDate = useMemo(
    () => new Date(todayDate.getFullYear(), todayDate.getMonth() + viewMonthOffset, 1),
    [todayDate, viewMonthOffset]
  );

  const year = displayDate.getFullYear();
  const month = displayDate.getMonth();
  const daysInCurrentMonth = useMemo(() => new Date(year, month + 1, 0).getDate(), [year, month]);

  const days = useMemo(() => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInPrevMonth = new Date(year, month, 0).getDate();
    const isCurrentMonthActual = todayDate.getMonth() === month && todayDate.getFullYear() === year;

    const calendarDays: { day: number; isCurrentMonth: boolean; isToday: boolean }[] = [];
    for (let i = firstDay - 1; i >= 0; i--) {
      calendarDays.push({ day: daysInPrevMonth - i, isCurrentMonth: false, isToday: false });
    }
    for (let i = 1; i <= daysInCurrentMonth; i++) {
      calendarDays.push({
        day: i,
        isCurrentMonth: true,
        isToday: isCurrentMonthActual && i === todayDate.getDate(),
      });
    }
    const remaining = 42 - calendarDays.length;
    for (let i = 1; i <= remaining; i++) {
      calendarDays.push({ day: i, isCurrentMonth: false, isToday: false });
    }
    return calendarDays;
  }, [year, month, daysInCurrentMonth, todayDate]);

  const hasMountedCalRef = useRef(false);

  useGSAP(
    () => {
      if (!hasMountedCalRef.current) {
        hasMountedCalRef.current = true;
        return;
      }
      if (days.length === 0 || !calendarRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          '.gsap-cal-day',
          { opacity: 0.35, scale: 0.92 },
          {
            opacity: 1,
            scale: 1,
            duration: 0.2,
            stagger: { amount: 0.14, from: 'start' },
            ease: 'power2.out',
            clearProps: 'transform,opacity',
          }
        );
      });
      return () => mm.revert();
    },
    { scope: calendarRef, dependencies: [year, month] }
  );

  const subsByDay = useMemo(() => {
    const map: Record<number, typeof subscriptions> = {};
    for (const sub of subscriptions) {
      const clampedDay = Math.min(Math.max(1, Number(sub.billing_day) || 1), daysInCurrentMonth);
      if (!map[clampedDay]) map[clampedDay] = [];
      map[clampedDay].push(sub);
    }
    return map;
  }, [subscriptions, daysInCurrentMonth]);

  const spendByDay = useMemo(() => {
    const map: Record<number, { total: number; count: number }> = {};
    const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    for (const tx of transactions) {
      if (!tx.date || !tx.date.startsWith(monthPrefix)) continue;
      if (tx.type === 'credit' || ['Savings', 'SecretVault', 'SecretVault_Processed', 'Income', 'Salary', 'Refund'].includes(tx.category)) {
        continue;
      }
      const dayNum = parseInt(tx.date.slice(8, 10), 10);
      if (!dayNum || isNaN(dayNum)) continue;
      if (!map[dayNum]) map[dayNum] = { total: 0, count: 0 };
      map[dayNum].total = Math.round((map[dayNum].total + (Number(tx.amount) || 0)) * 100) / 100;
      map[dayNum].count += 1;
    }
    return map;
  }, [transactions, year, month]);

  const isViewingCurrentMonth = viewMonthOffset === 0;
  const daysLeft = isViewingCurrentMonth ? daysInCurrentMonth - todayDate.getDate() : daysInCurrentMonth;
  const selectedDaySubs = selectedDay ? (subsByDay[selectedDay] || []) : [];
  const selectedDaySpend = selectedDay ? spendByDay[selectedDay] : undefined;

  return (
    <div ref={calendarRef} className="bg-[#111114] rounded-2xl p-4 border border-white/[0.07]">
      <div className="flex justify-between items-center mb-3 gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-display font-semibold text-white">
            {CAL_MONTH_YEAR_FMT.format(displayDate)}
          </h3>
          <span className="text-[11px] text-slate-400">
            {isViewingCurrentMonth ? `${daysLeft}d left in month` : `${daysInCurrentMonth} days`}
            {subscriptions.length > 0 ? (
              <span className="text-amber-300/90"> • {subscriptions.length} {subscriptions.length === 1 ? 'bill' : 'bills'}</span>
            ) : null}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isViewingCurrentMonth && (
            <button
              type="button"
              onClick={() => {
                soundFX.playCoin();
                setViewMonthOffset(0);
                setSelectedDay(null);
              }}
              className="px-2 py-1 text-[10px] font-semibold bg-sky-400/15 text-sky-300 border border-sky-400/25 rounded-lg cursor-pointer"
            >
              Today
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setViewMonthOffset(v => v - 1);
              setSelectedDay(null);
            }}
            className="p-1.5 bg-white/[0.05] hover:bg-white/10 border border-white/[0.07] text-slate-300 rounded-lg cursor-pointer"
            title="Previous month"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMonthOffset(v => v + 1);
              setSelectedDay(null);
            }}
            className="p-1.5 bg-white/[0.05] hover:bg-white/10 border border-white/[0.07] text-slate-300 rounded-lg cursor-pointer"
            title="Next month"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          {onAddSubscription && (
            <button
              type="button"
              onClick={() => {
                soundFX.playCoin();
                onAddSubscription();
              }}
              className="p-1.5 bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/25 text-amber-300 rounded-lg transition-colors cursor-pointer"
              title="Add Subscription"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => (
          <div key={day} className="text-[10px] font-medium text-slate-500 uppercase">
            {day}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {days.map((d, i) => {
          const daySubs = d.isCurrentMonth ? (subsByDay[d.day] || []) : [];
          const daySpend = d.isCurrentMonth ? spendByDay[d.day] : undefined;
          const hasSubs = daySubs.length > 0;
          const hasSpend = Boolean(daySpend && daySpend.total > 0);
          const isSelected = d.isCurrentMonth && selectedDay === d.day;
          const primarySub = daySubs[0];
          const accentColor = primarySub ? getCategoryColor(primarySub.category || 'Entertainment') : '#fbbf24';

          return (
            <button
              key={`${year}-${month}-${i}`}
              type="button"
              disabled={!d.isCurrentMonth}
              onClick={() => {
                if (!d.isCurrentMonth) return;
                soundFX.playCoin();
                setSelectedDay(prev => (prev === d.day ? null : d.day));
              }}
              className={cn(
                'gsap-cal-day h-10 flex flex-col items-center justify-center text-[11px] rounded-lg transition-all tabular-nums relative',
                d.isToday
                  ? 'bg-sky-400 text-slate-950 font-bold'
                  : isSelected
                    ? 'bg-indigo-500/25 border border-indigo-400/50 text-white font-semibold'
                    : hasSubs
                      ? 'bg-amber-500/[0.08] border border-amber-400/25 text-white hover:bg-amber-500/[0.14] cursor-pointer'
                      : !d.isCurrentMonth
                        ? 'text-slate-700 cursor-default'
                        : 'text-slate-300 hover:bg-white/[0.05] cursor-pointer'
              )}
              title={hasSubs ? daySubs.map(s => `${s.merchant} (${formatCurrency(s.amount)})`).join(', ') : undefined}
            >
              <span className={cn((hasSubs || hasSpend) && 'leading-none text-[10px]')}>{d.day}</span>
              {hasSubs && primarySub ? (
                <span className="mt-0.5 flex items-center gap-0.5">
                  <span
                    className={cn(
                      'inline-flex items-center justify-center rounded-[4px]',
                      d.isToday && 'bg-[#090B10] p-[1.5px]'
                    )}
                    style={{ color: d.isToday ? '#FFFFFF' : accentColor }}
                  >
                    <SubscriptionLogo
                      merchant={primarySub.merchant}
                      category={primarySub.category}
                      size="xs"
                    />
                  </span>
                  {daySubs.length > 1 && (
                    <span
                      className={cn(
                        'inline-flex items-center justify-center rounded-[4px]',
                        d.isToday && 'bg-[#090B10] p-[1px]'
                      )}
                      style={{ color: d.isToday ? '#FFFFFF' : accentColor }}
                    >
                      <SubscriptionLogo
                        merchant={daySubs[1].merchant}
                        category={daySubs[1].category}
                        size="xs"
                        className="w-3 h-3"
                      />
                    </span>
                  )}
                </span>
              ) : hasSpend ? (
                <span
                  className={cn(
                    'mt-1 w-1.5 h-1.5 rounded-full',
                    d.isToday ? 'bg-slate-950' : 'bg-indigo-400/80'
                  )}
                />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Interactive Selected Day Summary & Bills */}
      {selectedDay && (
        <div className="mt-3 pt-3 border-t border-white/[0.07] space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300 font-medium">
              {CAL_SHORT_MONTH_FMT.format(displayDate)} {selectedDay}
              {selectedDaySpend ? (
                <span className="text-indigo-300 ml-2">
                  • Spent {formatCurrency(selectedDaySpend.total)} ({selectedDaySpend.count})
                </span>
              ) : (
                <span className="text-slate-500 ml-2">• No spending logged</span>
              )}
            </span>
            <button
              type="button"
              onClick={() => setSelectedDay(null)}
              className="p-1 text-slate-400 hover:text-white rounded-md cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {selectedDaySubs.map((sub, idx) => {
            const subColor = getCategoryColor(sub.category || 'Entertainment');
            return (
              <div
                key={sub.id || idx}
                className="flex items-center justify-between p-2.5 bg-[#18181C] border border-white/[0.06] rounded-xl"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 bg-[#111114] border border-white/[0.06]"
                    style={{ color: subColor }}
                  >
                    <SubscriptionLogo merchant={sub.merchant} category={sub.category} size="md" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">{sub.merchant}</p>
                    <p className="text-[10px] text-slate-400">Repeats monthly</p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="text-xs font-semibold text-amber-300 tabular-nums">{formatCurrency(sub.amount)}</span>
                  {sub.id && onDeleteSubscription && (
                    <button
                      type="button"
                      onClick={() => {
                        soundFX.playSoftThud();
                        onDeleteSubscription(sub.id!);
                      }}
                      className="text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                      title="Delete subscription"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
