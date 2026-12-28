/**
 * Fixed-window failure counter, per key (a client address). In memory and per
 * instance, so it is a speed bump against key guessing rather than a global rate
 * limit — the 256-bit key space is what actually stops guessing. Its job is to
 * keep a noisy client from turning failed attempts into database lookups.
 *
 * Bounded: at most `maxKeys` entries are tracked, oldest evicted first, so a flood
 * of distinct addresses costs memory proportional to the bound, not the flood.
 */
export interface FailureThrottle {
  /** True when `key` has exhausted its failures for the current window. */
  readonly isBlocked: (key: string, now: number) => boolean;
  readonly recordFailure: (key: string, now: number) => void;
}

export interface FailureThrottleOptions {
  readonly limit?: number;
  readonly windowMs?: number;
  readonly maxKeys?: number;
}

export const makeFailureThrottle = (options: FailureThrottleOptions = {}): FailureThrottle => {
  const limit = options.limit ?? 30;
  const windowMs = options.windowMs ?? 60_000;
  const maxKeys = options.maxKeys ?? 10_000;
  const windows = new Map<string, { start: number; failures: number }>();

  const current = (key: string, now: number) => {
    const entry = windows.get(key);
    if (entry === undefined || now - entry.start >= windowMs) return undefined;
    return entry;
  };

  return {
    isBlocked: (key, now) => (current(key, now)?.failures ?? 0) >= limit,
    recordFailure: (key, now) => {
      const entry = current(key, now);
      if (entry !== undefined) {
        entry.failures += 1;
        return;
      }
      windows.delete(key);
      if (windows.size >= maxKeys) {
        const oldest = windows.keys().next();
        if (oldest.done !== true) windows.delete(oldest.value);
      }
      windows.set(key, { start: now, failures: 1 });
    },
  };
};

/**
 * The address a throttle keys on. Behind Vercel and most proxies the platform
 * sets the first `x-forwarded-for` hop; a direct caller can forge it, which only
 * lets them pick their own bucket.
 */
export const clientAddress = (headers: Headers): string => {
  const forwarded = headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first.slice(0, 64);
  return (headers.get("x-real-ip") ?? "unknown").trim().slice(0, 64) || "unknown";
};
