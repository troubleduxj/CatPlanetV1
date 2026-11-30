import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { issueSessionToken, requireRegisteredUser, verifySessionPayload } from './auth';
import { tokenTtlSeconds, type Bindings } from './env';
import type { AppEnv } from './env';

function makeEnv(extra: Partial<Bindings> = {}): Bindings {
  return {
    DB: {} as D1Database,
    THUMBNAILS: {} as R2Bucket,
    AUTH_SECRET: 'unit-test-secret-key',
    ...extra,
  };
}

function makeDbBackedEnv(userRow: { email: string | null; token_version: number } | null): Bindings {
  const db = {
    prepare: () => ({
      bind: () => ({
        all: async () => ({ results: userRow ? [userRow] : [] }),
        raw: async () => (userRow ? [[userRow.email, userRow.token_version]] : []),
        first: async () => userRow,
      }),
    }),
  } as unknown as D1Database;
  return makeEnv({ DB: db });
}

describe('auth JWT & tokenVersion', () => {
  it('embeds and verifies userId and tokenVersion', async () => {
    const env = makeEnv();
    const token = await issueSessionToken(env, 'user-123', 4);
    const payload = await verifySessionPayload(env, token);
    expect(payload).toEqual({ userId: 'user-123', tokenVersion: 4 });
  });

  it('rejects tokens signed with a different secret', async () => {
    const token = await issueSessionToken(makeEnv({ AUTH_SECRET: 'secret-a' }), 'user-1', 0);
    const payload = await verifySessionPayload(makeEnv({ AUTH_SECRET: 'secret-b' }), token);
    expect(payload).toBeNull();
  });

  it('defaults TTL to 30 days and respects valid AUTH_TOKEN_TTL_DAYS overrides', () => {
    expect(tokenTtlSeconds(makeEnv())).toBe(30 * 86400);
    expect(tokenTtlSeconds(makeEnv({ AUTH_TOKEN_TTL_DAYS: '7' }))).toBe(7 * 86400);
    // invalid values fall back to 30 days
    expect(tokenTtlSeconds(makeEnv({ AUTH_TOKEN_TTL_DAYS: '0' }))).toBe(30 * 86400);
    expect(tokenTtlSeconds(makeEnv({ AUTH_TOKEN_TTL_DAYS: '9999' }))).toBe(30 * 86400);
  });
});

describe('requireRegisteredUser guard', () => {
  const app = new Hono<AppEnv>().post('/protected', requireRegisteredUser, (c) =>
    c.json({ ok: true, userId: c.get('userId') }),
  );

  it('rejects unauthenticated guests with 401', async () => {
    const env = makeDbBackedEnv(null);
    const res = await app.request('/protected', { method: 'POST' }, env);
    expect(res.status).toBe(401);
  });

  it('rejects legacy anonymous tokens (no email) with 403 not_registered', async () => {
    const env = makeDbBackedEnv({ email: null, token_version: 0 });
    const token = await issueSessionToken(env, 'anon-1', 0);
    const res = await app.request(
      '/protected',
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
      env,
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not_registered' });
  });

  it('allows registered logged-in users with matching tokenVersion', async () => {
    const env = makeDbBackedEnv({ email: 'cat@example.com', token_version: 2 });
    const token = await issueSessionToken(env, 'reg-1', 2);
    const res = await app.request(
      '/protected',
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
      env,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, userId: 'reg-1' });
  });

  it('rejects revoked tokens when tokenVersion does not match', async () => {
    const env = makeDbBackedEnv({ email: 'cat@example.com', token_version: 3 });
    const token = await issueSessionToken(env, 'reg-1', 2);
    const res = await app.request(
      '/protected',
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
      env,
    );
    expect(res.status).toBe(401);
  });
});
