import { createMiddleware } from 'hono/factory';
import type { AppEnv } from '../env';

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * In-memory fixed-window limiter, keyed by client IP + route.
 * Approximate across Worker isolates — sufficient protection for auth
 * endpoints in v2; swap for D1-backed or WAF rules if abuse appears.
 */
const buckets = new Map<string, Bucket>();

export function rateLimit(maxPerWindow: number, windowMs = 60_000) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const ip = c.req.header('CF-Connecting-IP') ?? 'local';
    const key = `${ip}:${new URL(c.req.url).pathname}`;
    const now = Date.now();
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt < now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      await next();
      return;
    }

    bucket.count += 1;
    if (bucket.count > maxPerWindow) {
      return c.json({ error: 'rate_limited' }, 429);
    }
    await next();
  });
}
