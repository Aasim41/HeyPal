'use client';

import { useEffect } from 'react';
import { useSMSSync } from '@/hooks/useSMSSync';
import { emitDataUpdated, subscribeDataUpdated } from '@/lib/dataEvents';
import { syncKoraWidgetSnapshot } from '@/lib/koraWidgetBridge';

/**
 * Globally mounts automatic SMS transaction sync, UPI push notification listener,
 * and silent background UPI receipt drain + live widget/ledger recalculation across all pages.
 */
export function HeyPalAutoExpenseSync() {
  const { syncNow } = useSMSSync(() => {
    emitDataUpdated('money');
  });

  useEffect(() => {
    const onManualScan = () => {
      syncNow(true);
    };
    window.addEventListener('heypal:scan-sms', onManualScan);

    // Keep Daily Safe-to-Spend, Spent Today, Widgets & native dedup ledger updated after EVERY transaction
    let timer: number | null = null;
    const unsub = subscribeDataUpdated((kind) => {
      if (kind !== 'money' && kind !== 'all') return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        syncKoraWidgetSnapshot().catch(() => {});
      }, 300);
    });

    return () => {
      window.removeEventListener('heypal:scan-sms', onManualScan);
      if (timer) window.clearTimeout(timer);
      unsub();
    };
  }, [syncNow]);

  return null;
}
