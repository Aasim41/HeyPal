'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';
import { db, todayISO } from './db';
import { saveHealthLog } from './koraStore';
import { syncKoraWidgetSnapshot } from './koraWidgetBridge';
import { emitDataUpdated } from './dataEvents';

interface NativeStepCounterPluginInterface {
  isAvailable(): Promise<{ available: boolean }>;
  checkPermission(): Promise<{ activity: 'granted' | 'denied' | 'prompt' }>;
  requestPermission(): Promise<{ activity: 'granted' | 'denied' | 'prompt' }>;
  getTodaySteps(): Promise<{ available: boolean; steps: number; permission: string }>;
}

const NativeStepCounter = registerPlugin<NativeStepCounterPluginInterface>('NativeStepCounter');

export interface StepSyncResult {
  available: boolean;
  permission: 'granted' | 'denied' | 'prompt' | 'unavailable';
  steps: number;
  updated: boolean;
}

export async function getStepSensorPermission(): Promise<'granted' | 'denied' | 'prompt' | 'unavailable'> {
  if (!Capacitor.isNativePlatform()) return 'unavailable';
  try {
    const avail = await NativeStepCounter.isAvailable();
    if (!avail.available) return 'unavailable';
    const perm = await NativeStepCounter.checkPermission();
    return perm.activity;
  } catch {
    return 'unavailable';
  }
}

export async function requestStepSensorPermission(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const res = await NativeStepCounter.requestPermission();
    return res.activity === 'granted';
  } catch {
    return false;
  }
}

/**
 * Reads today's steps from the phone's hardware TYPE_STEP_COUNTER sensor and automatically
 * merges them into today's Health log (never decreases manually logged higher values).
 */
export async function syncPhoneStepsToHealthLog(options?: { requestIfNeeded?: boolean }): Promise<StepSyncResult> {
  if (!Capacitor.isNativePlatform()) {
    return { available: false, permission: 'unavailable', steps: 0, updated: false };
  }

  try {
    const avail = await NativeStepCounter.isAvailable();
    if (!avail.available) {
      return { available: false, permission: 'unavailable', steps: 0, updated: false };
    }

    let perm = (await NativeStepCounter.checkPermission()).activity;
    if (perm !== 'granted' && options?.requestIfNeeded) {
      perm = (await NativeStepCounter.requestPermission()).activity;
    }
    if (perm !== 'granted') {
      return { available: true, permission: perm, steps: 0, updated: false };
    }

    const res = await NativeStepCounter.getTodaySteps();
    const hardwareSteps = Math.max(0, Math.round(res.steps || 0));
    const today = todayISO();
    const cur = await db.healthLogs.get(`health_${today}`);
    const prevSteps = cur?.steps || 0;

    if (hardwareSteps > prevSteps) {
      await saveHealthLog({ steps: hardwareSteps });
      await syncKoraWidgetSnapshot();
      emitDataUpdated('health');
      return { available: true, permission: 'granted', steps: hardwareSteps, updated: true };
    }
    return { available: true, permission: 'granted', steps: prevSteps, updated: false };
  } catch {
    return { available: false, permission: 'unavailable', steps: 0, updated: false };
  }
}
