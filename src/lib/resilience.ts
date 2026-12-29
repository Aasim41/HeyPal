/**
 * Lightweight client-side resilience helpers for HeyPal:
 *  - fetchWithTimeout(): AbortController-backed timeout so outbound calls never hang indefinitely
 *  - CircuitBreaker: fails fast after repeated failures so one flaky dependency cannot cascade
 *  - makeIdempotencyKey(): deterministic/safe mutation idempotency key builder
 */

export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs: number = 12_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(100, timeoutMs));
  try {
    return await fetch(url, {
      ...options,
      signal: options.signal ?? controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export class CircuitBreaker {
  private failures = 0;
  private openedAtMs = 0;

  constructor(
    private readonly failureThreshold: number = 3,
    private readonly resetTimeoutMs: number = 30_000
  ) {}

  public isOpen(nowMs: number = Date.now()): boolean {
    if (this.failures < this.failureThreshold) return false;
    if (nowMs - this.openedAtMs >= this.resetTimeoutMs) {
      // Allow a single half-open probe
      this.failures = this.failureThreshold - 1;
      return false;
    }
    return true;
  }

  public getState(nowMs: number = Date.now()): 'closed' | 'open' | 'half-open' {
    if (this.failures < this.failureThreshold) return 'closed';
    if (nowMs - this.openedAtMs >= this.resetTimeoutMs) return 'half-open';
    return 'open';
  }

  public async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.isOpen()) {
      throw new Error('Circuit breaker is open — skipping outbound request temporarily.');
    }
    try {
      const result = await fn();
      this.failures = 0;
      this.openedAtMs = 0;
      return result;
    } catch (err) {
      this.failures += 1;
      if (this.failures >= this.failureThreshold) {
        this.openedAtMs = Date.now();
      }
      throw err;
    }
  }
}

export function makeIdempotencyKey(parts: Array<string | number | undefined | null>): string {
  const seed = parts
    .map((p) => String(p ?? '').trim().toLowerCase())
    .join('|');
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `idem_${(hash >>> 0).toString(36)}`;
}
