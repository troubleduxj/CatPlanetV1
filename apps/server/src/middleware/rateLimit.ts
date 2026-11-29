import { createMiddleware } from 'hono/factory';
import type { AppEnv, Bindings } from '../env';

interface Bucket {
  count: number;
  resetAt: number;
}

/** Fallback in-memory buckets used only when D1 is unavailable (e.g. unit tests). */
const memoryBuckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  resetAt: number;
}

/**
 * Atomic fixed-window counter backed by D1 `rate_limits` table so limits hold
 * across Workers isolates and cold starts. Falls back to in-memory map if D1
 * is unavailable or not yet migrated.
 */
export async function checkRateLimit(
  db: Bindings['DB'] | undefined,
  key: string,
  maxPerWindow: number,
  windowMs: number,
  now = Date.now(),
): Promise<RateLimitResult> {
  const nextReset = now + windowMs;

  if (typeof db?.prepare === 'function') {
    try {
      const row = await db
        .prepare(
          `INSERT INTO rate_limits (key, count, reset_at)
           VALUES (?1, 1, ?2)
           ON CONFLICT(key) DO UPDATE SET
             count = CASE WHEN rate_limits.reset_at <= ?3 THEN 1 ELSE rate_limits.count + 1 END,
             reset_at = CASE WHEN rate_limits.reset_at <= ?3 THEN ?2 ELSE rate_limits.reset_at END
           RETURNING count, reset_at`,
        )
        .bind(key, nextReset, now)
        .first<{ count: number; reset_at: number }>();

      if (row) {
        return {
          allowed: row.count <= maxPerWindow,
          count: row.count,
          resetAt: row.reset_at,
        };
      }
    } catch (e) {
      console.warn('[rateLimit] D1 fallback to memory', e);
    }
  }

  const bucket = memoryBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    memoryBuckets.set(key, { count: 1, resetAt: nextReset });
    return { allowed: true, count: 1, resetAt: nextReset };
  }
  bucket.count += 1;
  return {
    allowed: bucket.count <= maxPerWindow,
    count: bucket.count,
    resetAt: bucket.resetAt,
  };
}

/** Clear in-memory fallback buckets (test helper). */
export function resetMemoryRateLimits(): void {
  memoryBuckets.clear();
}

export function rateLimit(maxPerWindow: number, windowMs = 60_000) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const ip = c.req.header('CF-Connecting-IP') ?? 'local';
    const key = `${ip}:${new URL(c.req.url).pathname}`;
    const now = Date.now();
    const res = await checkRateLimit(c.env.DB, key, maxPerWindow, windowMs, now);

    if (!res.allowed) {
      const retryAfterSec = Math.max(1, Math.ceil((res.resetAt - now) / 1000));
      c.header('Retry-After', String(retryAfterSec));
      return c.json({ error: 'rate_limited' }, 429);
    }
    await next();
  });
}
