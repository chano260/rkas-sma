interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

// shortcut: in-memory Map resets on restart and is per-process; upgrade to Redis if running multiple Node instances
export function checkRateLimit(
  key: string,
  maxAttempts: number = 5,
  _windowMs: number = 15 * 60 * 1000,
  now: number = Date.now()
): { allowed: boolean; retryAfterSec: number } {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (b.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((b.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedAttempt(
  key: string,
  windowMs: number = 15 * 60 * 1000,
  now: number = Date.now()
): void {
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
}

export function clearRateLimit(key: string): void {
  buckets.delete(key);
}
