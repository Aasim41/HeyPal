import { useState, useEffect, useCallback, useRef } from 'react';
import { getSummary, getCategories, getTrends, getForecast, getSubscriptions } from '../lib/api';
import { isAuthenticated } from '../lib/auth';
import { scheduleDailyEveningRecap } from '../lib/notifications';
import { usePathname } from 'next/navigation';

export interface UseExpenseDataOptions {
  includeCategories?: boolean;
  includeTrends?: boolean;
  includeForecast?: boolean;
  includeSubscriptions?: boolean;
  scheduleRecap?: boolean;
  enabled?: boolean;
}

function readCachedJSON<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function useExpenseData(options: UseExpenseDataOptions = {}) {
  const {
    includeCategories = true,
    includeTrends = true,
    includeForecast = false,
    includeSubscriptions = true,
    scheduleRecap = true,
    enabled = true,
  } = options;

  const [summary, setSummary] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [trends, setTrends] = useState<any[]>([]);
  const [forecast, setForecast] = useState<any>(null);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pathname = usePathname();
  const hasLoadedRef = useRef(false);
  const inFlightRef = useRef(false);
  const lastFetchAtRef = useRef(0);
  const lastRecapSigRef = useRef('');
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const fetchData = useCallback(async (silent = false, force = false) => {
    if (!enabled) {
      if (isMountedRef.current) setLoading(false);
      return;
    }

    const now = Date.now();
    if (!force && (inFlightRef.current || (silent && now - lastFetchAtRef.current < 800))) {
      return;
    }

    inFlightRef.current = true;
    try {
      if (!isAuthenticated()) {
        if (isMountedRef.current) setLoading(false);
        return;
      }

      if (!silent && !hasLoadedRef.current && isMountedRef.current) {
        // Hydrate from localStorage SWR cache immediately before awaiting IndexedDB
        const cachedSum = readCachedJSON<any>('lumina_summary');
        const cachedCats = includeCategories ? readCachedJSON<any[]>('lumina_categories') : null;
        const cachedTrends = includeTrends ? readCachedJSON<any[]>('lumina_trends') : null;
        const cachedSubs = includeSubscriptions ? readCachedJSON<any[]>('lumina_subscriptions') : null;

        if (cachedSum) {
          setSummary(cachedSum);
          if (cachedCats) setCategories(cachedCats);
          if (cachedTrends) setTrends(cachedTrends);
          if (cachedSubs) setSubscriptions(cachedSubs);
          setLoading(false);
          hasLoadedRef.current = true;
        } else {
          setLoading(true);
        }
      }
      if (isMountedRef.current) setError(null);

      const [sumData, catData, trendData, forecastData, subData] = await Promise.all([
        getSummary().catch(() => null),
        includeCategories ? getCategories().catch(() => []) : Promise.resolve(null),
        includeTrends ? getTrends().catch(() => []) : Promise.resolve(null),
        includeForecast ? getForecast().catch(() => null) : Promise.resolve(null),
        includeSubscriptions ? getSubscriptions().catch(() => []) : Promise.resolve(null),
      ]);

      if (!isMountedRef.current) return;

      lastFetchAtRef.current = Date.now();
      setSummary(sumData);
      if (catData !== null) setCategories(catData || []);
      if (trendData !== null) setTrends(trendData || []);
      if (includeForecast) setForecast(forecastData);
      if (subData !== null) setSubscriptions(subData || []);
      hasLoadedRef.current = true;

      if (typeof window !== 'undefined') {
        try {
          if (sumData) localStorage.setItem('lumina_summary', JSON.stringify(sumData));
          if (catData !== null) localStorage.setItem('lumina_categories', JSON.stringify(catData || []));
          if (trendData !== null) localStorage.setItem('lumina_trends', JSON.stringify(trendData || []));
          if (subData !== null) localStorage.setItem('lumina_subscriptions', JSON.stringify(subData || []));
        } catch {}
      }

      if (scheduleRecap && sumData) {
        const cap = sumData.daily_start_cap || sumData.daily_allowance;
        const recapSig = `${Math.round(sumData.spent_today || 0)}:${Math.round(cap || 0)}:${sumData.today_tx_count || 0}`;
        if (lastRecapSigRef.current !== recapSig) {
          lastRecapSigRef.current = recapSig;
          scheduleDailyEveningRecap(sumData.spent_today, cap, sumData.today_tx_count);
        }
      }
    } catch (err: any) {
      console.error('Dashboard data fetch error:', err);
      if (isMountedRef.current) setError(err.message || 'Failed to fetch dashboard data');
    } finally {
      inFlightRef.current = false;
      if (isMountedRef.current) setLoading(false);
    }
  }, [enabled, includeCategories, includeTrends, includeForecast, includeSubscriptions, scheduleRecap]);

  useEffect(() => {
    if (enabled) {
      fetchData(false, true);
    }
  }, [fetchData, pathname, enabled]);

  useEffect(() => {
    if (!enabled) return;

    const handleExplicitRefresh = () => {
      fetchData(true, true);
    };

    const handleThrottledFocus = () => {
      fetchData(true, false);
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchData(true, false);
      }
    };

    window.addEventListener('lumina_refresh_data', handleExplicitRefresh);
    window.addEventListener('focus', handleThrottledFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Sync automatically at local midnight so daily limits and calendar update on date change
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleMidnightRefresh = () => {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
      midnightTimer = setTimeout(() => {
        fetchData(true, true);
        scheduleMidnightRefresh();
      }, delayMs);
    };
    scheduleMidnightRefresh();

    return () => {
      window.removeEventListener('lumina_refresh_data', handleExplicitRefresh);
      window.removeEventListener('focus', handleThrottledFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (midnightTimer) clearTimeout(midnightTimer);
    };
  }, [fetchData, enabled]);

  const refresh = useCallback(() => fetchData(false, true), [fetchData]);

  return {
    summary,
    categories,
    trends,
    forecast,
    subscriptions,
    loading,
    error,
    refresh
  };
}
