'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';
import type { DBKoraProfile } from './db';
import {
  getExactAlarmSettingState,
  getKoraNotificationPermissionState,
  requestExactAlarmPermission,
  requestKoraNotificationPermission,
  scheduleStaggeredDailyFlow,
} from './koraNotifications';
import {
  getStepSensorPermission,
  requestStepSensorPermission,
  syncPhoneStepsToHealthLog,
} from './nativeStepCounter';

interface NativeSmsPermissionPlugin {
  requestPermission(): Promise<{ granted: boolean }>;
}

const NativeSms = registerPlugin<NativeSmsPermissionPlugin>('NativeSms');

export interface OnboardingPermissionsSummary {
  notifications: boolean;
  steps: boolean;
  sms: boolean;
  exactAlarm: 'granted' | 'denied' | 'unsupported';
}

/**
 * Requests all core Android runtime permissions sequentially right after onboarding finishes
 * so Android displays each dialog cleanly without dropping overlapping prompts.
 */
export async function requestAllOnboardingPermissions(
  profile: DBKoraProfile
): Promise<OnboardingPermissionsSummary> {
  const result: OnboardingPermissionsSummary = {
    notifications: false,
    steps: false,
    sms: false,
    exactAlarm: 'unsupported',
  };

  // 1. Notifications (POST_NOTIFICATIONS) — skip if already granted
  try {
    const curNotif = await getKoraNotificationPermissionState();
    result.notifications =
      curNotif === 'granted' ? true : await requestKoraNotificationPermission();
    if (result.notifications) {
      await scheduleStaggeredDailyFlow(profile);
    }
  } catch {}

  if (!Capacitor.isNativePlatform()) {
    return result;
  }

  // Mark one-time prompts done so KoraNotificationBootstrap doesn't re-prompt immediately
  try {
    window.localStorage.setItem('heypal_notif_prompted_v2', '1');
    window.localStorage.setItem('heypal_steps_prompted_v1', '1');
  } catch {}

  // 2. Physical Activity / Hardware Step Counter — skip if already granted
  try {
    const curSteps = await getStepSensorPermission();
    result.steps =
      curSteps === 'granted' ? true : await requestStepSensorPermission();
    if (result.steps) {
      await syncPhoneStepsToHealthLog();
    }
  } catch {}

  // 3. Bank & Expense SMS Auto-Read (READ_SMS)
  try {
    const smsRes = await NativeSms.requestPermission();
    result.sms = Boolean(smsRes?.granted);
  } catch {}

  // 4. Exact Alarms (only opens settings if Android still reports 'denied')
  try {
    const exactState = await getExactAlarmSettingState();
    if (exactState === 'denied') {
      result.exactAlarm = await requestExactAlarmPermission();
    } else {
      result.exactAlarm = exactState;
    }
  } catch {}

  return result;
}
