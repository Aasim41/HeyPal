import { useEffect, useState } from 'react';

/**
 * Delays updating a rapidly changing value (e.g. search input) so expensive
 * list filtering does not run on every single keystroke on budget phones.
 */
export function useDebouncedValue<T>(value: T, delayMs: number = 180): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(id);
  }, [value, delayMs]);

  return debounced;
}
