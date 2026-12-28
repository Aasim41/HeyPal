'use client';

import { useEffect } from 'react';
import { useSMSSync } from '@/hooks/useSMSSync';
import { emitDataUpdated } from '@/lib/dataEvents';
import { syncKoraWidgetSnapshot } from '@/lib/koraWidgetBridge';

/**
 * Globally mounts automatic SMS transaction sync, UPI push notification listener,
 * and one-click shared UPI receipt OCR logging across all HeyPal pages.
 */
export function HeyPalAutoExpenseSync() {
  const { syncNow } = useSMSSync(() => {
    emitDataUpdated('money');
    syncKoraWidgetSnapshot().catch(() => {});
  });

  useEffect(() => {
    const onManualScan = () => {
      syncNow(true);
    };
    window.addEventListener('heypal:scan-sms', onManualScan);
    return () => {
      window.removeEventListener('heypal:scan-sms', onManualScan);
    };
  }, [syncNow]);

  return null;
}
