'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';

interface HeyPalBiometricPluginInterface {
  isAvailable(): Promise<{ available: boolean; status?: number; error?: string }>;
  authenticate(opts: { title?: string; subtitle?: string }): Promise<{
    verified: boolean;
    code?: number;
    error?: string;
  }>;
}

const HeyPalBiometric = registerPlugin<HeyPalBiometricPluginInterface>('HeyPalBiometric');

export function isBiometricPlatform(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function checkBiometricAvailable(): Promise<boolean> {
  if (!isBiometricPlatform()) return false;
  try {
    const res = await HeyPalBiometric.isAvailable();
    return Boolean(res?.available);
  } catch {
    return false;
  }
}

export async function promptBiometricUnlock(
  title = 'Unlock HeyPal',
  subtitle = 'Verify with fingerprint, face, or device PIN'
): Promise<{ verified: boolean; error?: string }> {
  if (!isBiometricPlatform()) return { verified: false, error: 'Available on Android app only' };
  try {
    const res = await HeyPalBiometric.authenticate({ title, subtitle });
    return { verified: Boolean(res?.verified), error: res?.error };
  } catch (err: any) {
    return { verified: false, error: err?.message || 'Verification failed' };
  }
}
