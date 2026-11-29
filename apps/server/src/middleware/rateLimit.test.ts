import { beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { checkRateLimit, rateLimit, resetMemoryRateLimits } from './rateLimit';

function makeFakeD1() {
  const rows = new Map<string, { count: number; reset_at: number }>();
  return {
    rows,
    prepare: () => ({
      bind: (key: string, nextReset: number, now: number) => ({
        first: async () => {
          const prev = rows.get(key);
          if (!prev || prev.reset_at <= now) {
            const next = { count: 1, reset_at: nextReset };
            rows.set(key, next);
            return next;
          }
          prev.count += 1;
          return { ...prev };
        },
      }),
    }),
  } as unknown as D1Database & { rows: Map<string, { count: number; reset_at: number }> };
}

describe('rateLimit middleware & D1 counter', () => {
  beforeEach(() => {
    resetMemoryRateLimits();
  });

  it('persists fixed-window counts in D1 and resets after window expiry', async () => {
    const db = makeFakeD1();
    const r1 = await checkRateLimit(db, '1.2.3.4:/login', 2, 60_000, 1_000);
    const r2 = await checkRateLimit(db, '1.2.3.4:/login', 2, 60_000, 2_000);
    const r3 = await checkRateLimit(db, '1.2.3.4:/login', 2, 60_000, 3_000);
    const r4 = await checkRateLimit(db, '1.2.3.4:/login', 2, 60_000, 62_000);

    expect(r1).toEqual({ allowed: true, count: 1, resetAt: 61_000 });
    expect(r2).toEqual({ allowed: true, count: 2, resetAt: 61_000 });
    expect(r3).toEqual({ allowed: false, count: 3, resetAt: 61_000 });
    expect(r4).toEqual({ allowed: true, count: 1, resetAt: 122_000 });
  });

  it('falls back to memory when D1 binding is absent and returns 429 with Retry-After', async () => {
    const app = new Hono<AppEnv>().post('/test', rateLimit(2, 60_000), (c) => c.json({ ok: true }));
    const env = { DB: {} as D1Database, THUMBNAILS: {} as R2Bucket };

    const req = () =>
      app.request('/test', { method: 'POST', headers: { 'CF-Connecting-IP': '9.9.9.9' } }, env);

    expect((await req()).status).toBe(200);
    expect((await req()).status).toBe(200);
    const blocked = await req();
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(await blocked.json()).toEqual({ error: 'rate_limited' });
  });
});
