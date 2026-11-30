import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import {
  issueSessionToken,
  requireAdmin,
  requireRegisteredUser,
  verifySessionPayload,
} from './auth';
import { isAdminEmail, parseAdminEmails, tokenTtlSeconds, type Bindings } from './env';
import type { AppEnv } from './env';

function makeEnv(extra: Partial<Bindings> = {}): Bindings {
  return {
    DB: {} as D1Database,
    THUMBNAILS: {} as R2Bucket,
    AUTH_SECRET: 'unit-test-secret-key',
    ...extra,
  };
}

interface MockUserRow {
  email: string | null;
  role: string;
  token_version: number;
  disabled_at: number | null;
}

function makeDbBackedEnv(
  userRow: MockUserRow | null,
  extra: Partial<Bindings> = {},
): Bindings {
  const db = {
    prepare: (sqlText: string) => ({
      bind: () => ({
        all: async () => ({ results: userRow ? [userRow] : [] }),
        raw: async () => {
          if (!userRow) return [];
          // Match Drizzle's column order for both requireRegisteredUser (3 cols) & requireAdmin (4 cols)
          if (sqlText.includes('"role"')) {
            return [[userRow.email, userRow.role, userRow.token_version, userRow.disabled_at]];
          }
          return [[userRow.email, userRow.token_version, userRow.disabled_at]];
        },
        first: async () => userRow,
      }),
    }),
  } as unknown as D1Database;
  return makeEnv({ DB: db, ...extra });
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
    expect(tokenTtlSeconds(makeEnv({ AUTH_TOKEN_TTL_DAYS: '0' }))).toBe(30 * 86400);
    expect(tokenTtlSeconds(makeEnv({ AUTH_TOKEN_TTL_DAYS: '9999' }))).toBe(30 * 86400);
  });

  it('parses ADMIN_EMAILS case-insensitively', () => {
    expect([...parseAdminEmails(' Boss@Example.com , ops@cat.app ')]).toEqual([
      'boss@example.com',
      'ops@cat.app',
    ]);
    const env = makeEnv({ ADMIN_EMAILS: 'Boss@Example.com, ops@cat.app' });
    expect(isAdminEmail(env, 'boss@example.com')).toBe(true);
    expect(isAdminEmail(env, 'OPS@CAT.APP')).toBe(true);
    expect(isAdminEmail(env, 'guest@example.com')).toBe(false);
    expect(isAdminEmail(env, null)).toBe(false);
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
    const env = makeDbBackedEnv({ email: null, role: 'user', token_version: 0, disabled_at: null });
    const token = await issueSessionToken(env, 'anon-1', 0);
    const res = await app.request(
      '/protected',
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
      env,
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not_registered' });
  });

  it('rejects disabled accounts with 403 account_disabled', async () => {
    const env = makeDbBackedEnv({
      email: 'banned@example.com',
      role: 'user',
      token_version: 1,
      disabled_at: 1796000000000,
    });
    const token = await issueSessionToken(env, 'banned-1', 1);
    const res = await app.request(
      '/protected',
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
      env,
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'account_disabled' });
  });

  it('allows registered active users with matching tokenVersion', async () => {
    const env = makeDbBackedEnv({
      email: 'cat@example.com',
      role: 'user',
      token_version: 2,
      disabled_at: null,
    });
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
    const env = makeDbBackedEnv({
      email: 'cat@example.com',
      role: 'user',
      token_version: 3,
      disabled_at: null,
    });
    const token = await issueSessionToken(env, 'reg-1', 2);
    const res = await app.request(
      '/protected',
      { method: 'POST', headers: { Authorization: `Bearer ${token}` } },
      env,
    );
    expect(res.status).toBe(401);
  });
});

describe('requireAdmin guard', () => {
  const app = new Hono<AppEnv>().get('/admin/check', requireAdmin, (c) =>
    c.json({ ok: true, adminId: c.get('userId') }),
  );

  it('rejects unauthenticated requests with 401', async () => {
    const env = makeDbBackedEnv(null);
    const res = await app.request('/admin/check', {}, env);
    expect(res.status).toBe(401);
  });

  it('rejects non-admin registered users with 403 admin_required', async () => {
    const env = makeDbBackedEnv({
      email: 'normal@example.com',
      role: 'user',
      token_version: 0,
      disabled_at: null,
    });
    const token = await issueSessionToken(env, 'u-normal', 0);
    const res = await app.request(
      '/admin/check',
      { headers: { Authorization: `Bearer ${token}` } },
      env,
    );
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'admin_required' });
  });

  it('allows users with DB role=admin', async () => {
    const env = makeDbBackedEnv({
      email: 'mod@example.com',
      role: 'admin',
      token_version: 0,
      disabled_at: null,
    });
    const token = await issueSessionToken(env, 'u-mod', 0);
    const res = await app.request(
      '/admin/check',
      { headers: { Authorization: `Bearer ${token}` } },
      env,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, adminId: 'u-mod' });
  });

  it('allows users listed in ADMIN_EMAILS even when DB role is user', async () => {
    const env = makeDbBackedEnv(
      {
        email: 'owner@example.com',
        role: 'user',
        token_version: 0,
        disabled_at: null,
      },
      { ADMIN_EMAILS: 'Owner@Example.com' },
    );
    const token = await issueSessionToken(env, 'u-owner', 0);
    const res = await app.request(
      '/admin/check',
      { headers: { Authorization: `Bearer ${token}` } },
      env,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, adminId: 'u-owner' });
  });
});
