export type DataUpdateKind =
  | 'health'
  | 'mood'
  | 'tasks'
  | 'habits'
  | 'money'
  | 'medicines'
  | 'reminders'
  | 'routine'
  | 'journal'
  | 'all';

/**
 * Broadcasts local IndexedDB mutations so every mounted grid, ring, and summary card
 * refreshes instantaneously (e.g. after a notification action button or hardware step sync).
 */
export function emitDataUpdated(kind: DataUpdateKind = 'all'): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent('heypal:data-updated', { detail: { kind } }));
    window.dispatchEvent(new Event('lumina_refresh_data'));
  } catch {}
}

export function subscribeDataUpdated(handler: (kind: DataUpdateKind) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onHeyPal = (ev: Event) => {
    const custom = ev as CustomEvent<{ kind?: DataUpdateKind }>;
    handler(custom.detail?.kind || 'all');
  };
  const onLegacy = () => handler('all');
  window.addEventListener('heypal:data-updated', onHeyPal);
  window.addEventListener('lumina_refresh_data', onLegacy);
  window.addEventListener('kora_profile_updated', onLegacy);
  return () => {
    window.removeEventListener('heypal:data-updated', onHeyPal);
    window.removeEventListener('lumina_refresh_data', onLegacy);
    window.removeEventListener('kora_profile_updated', onLegacy);
  };
}
