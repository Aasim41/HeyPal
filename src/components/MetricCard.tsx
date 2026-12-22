import { ReactNode } from 'react';
import { cn, formatTitleCase } from '@/lib/utils';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string | number | ReactNode;
  icon: ReactNode;
  theme?: 'blue' | 'green' | 'purple' | 'yellow' | 'red';
  trend?: {
    value: number;
    isPositive: boolean;
  };
  subtitle?: string;
  className?: string;
  onClick?: () => void;
}

const ICON_WRAPPER_THEMES: Record<NonNullable<MetricCardProps['theme']>, string> = {
  blue: 'bg-blue-500/12 text-blue-400',
  green: 'bg-emerald-500/12 text-emerald-400',
  purple: 'bg-purple-500/12 text-purple-400',
  yellow: 'bg-amber-500/12 text-amber-400',
  red: 'bg-rose-500/12 text-rose-400',
};

export function MetricCard({
  title,
  value,
  icon,
  theme = 'blue',
  trend,
  subtitle,
  className,
  onClick,
}: MetricCardProps) {
  const displayValue =
    typeof value === 'string' && isNaN(Number(value)) && !value.startsWith('₹') && !value.startsWith('$')
      ? formatTitleCase(value)
      : value;

  return (
    <div
      className={cn(
        'bg-[#111114] border border-white/[0.07] rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors',
        className,
        onClick && 'cursor-pointer hover:border-white/15 active:scale-[0.98]'
      )}
      onClick={onClick}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-400 truncate">{formatTitleCase(title)}</p>
        <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0', ICON_WRAPPER_THEMES[theme])}>
          {icon}
        </div>
      </div>

      <div>
        <div className="text-xl font-display font-bold text-white tracking-tight truncate tabular-nums">
          {displayValue}
        </div>
        {subtitle && (
          <p className="text-[11px] text-slate-500 mt-0.5 truncate">{subtitle}</p>
        )}
        {trend && (
          <div className="mt-1.5 text-[11px] font-medium text-slate-400 flex items-center">
            {trend.isPositive ? (
              <ArrowUpRight className="w-3.5 h-3.5 mr-1 text-emerald-400" />
            ) : (
              <ArrowDownRight className="w-3.5 h-3.5 mr-1 text-rose-400" />
            )}
            <span>{Math.abs(trend.value).toFixed(1)}% vs last month</span>
          </div>
        )}
      </div>
    </div>
  );
}
