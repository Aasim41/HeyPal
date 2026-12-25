'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';
import { db, todayISO } from './db';
import { saveHealthLog } from './koraStore';
import { emitDataUpdated } from './dataEvents';

interface NativeUsageStatsInterface {
  checkPermission(): Promise<{ granted: boolean }>;
  requestPermission(): Promise<{ opened: boolean }>;
  getDailyUsage(): Promise<{
    granted: boolean;
    screenTimeMin: number;
    detectedSleepHours: number;
    lastBedtimeMs?: number;
    lastWakeMs?: number;
  }>;
}

const NativeUsageStats = registerPlugin<NativeUsageStatsInterface>('NativeUsageStats');

export async function getUsageStatsPermission(): Promise<'granted' | 'denied' | 'unavailable'> {
  if (!Capacitor.isNativePlatform()) return 'unavailable';
  try {
    const res = await NativeUsageStats.checkPermission();
    return res.granted ? 'granted' : 'denied';
  } catch {
    return 'unavailable';
  }
}

export async function openUsageStatsSettings(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    await NativeUsageStats.requestPermission();
    return true;
  } catch {
    return false;
  }
}

/**
 * Passively syncs today's foreground screen time and last night's phone-inactive sleep window.
 * Never prompts automatically if Usage Access isn't enabled; returns granted status cleanly.
 */
export async function syncScreenTimeAndSleep(): Promise<{
  granted: boolean;
  screenTimeMin: number;
  detectedSleepHours: number;
}> {
  if (!Capacitor.isNativePlatform()) {
    return { granted: false, screenTimeMin: 0, detectedSleepHours: 0 };
  }
  try {
    const res = await NativeUsageStats.getDailyUsage();
    if (!res.granted) return { granted: false, screenTimeMin: 0, detectedSleepHours: 0 };

    const today = todayISO();
    const cur = await db.healthLogs.get(`health_${today}`);
    const patch: Record<string, any> = {};

    if (res.screenTimeMin >= 0 && res.screenTimeMin !== (cur?.screenTimeMin || -1)) {
      patch.screenTimeMin = res.screenTimeMin;
    }
    if (res.detectedSleepHours >= 3 && res.detectedSleepHours <= 13) {
      patch.sleepHours = res.detectedSleepHours;
      patch.sleepSource = 'screen_analysis';
      patch.sleepQuality = res.detectedSleepHours >= 7.5 ? 5 : res.detectedSleepHours >= 6 ? 4 : 3;
    }

    if (Object.keys(patch).length > 0) {
      await saveHealthLog(patch, today);
      emitDataUpdated('health');
    }

    return {
      granted: true,
      screenTimeMin: res.screenTimeMin || 0,
      detectedSleepHours: res.detectedSleepHours || 0,
    };
  } catch {
    return { granted: false, screenTimeMin: 0, detectedSleepHours: 0 };
  }
}

export function formatScreenTime(mins?: number): string {
  const safe = Math.max(0, Math.round(mins || 0));
  if (safe === 0) return '—';
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
