import { createMiddleware } from 'hono/factory';
import { sign, verify } from 'hono/jwt';
import { eq } from 'drizzle-orm';
import type { AppEnv } from './env';
import { authSecret, isAdminEmail, tokenTtlSeconds } from './env';
import { createDb } from './db';
import { users } from './db/schema';

export interface SessionPayload {
  userId: string;
  /** Token version embedded in JWT; defaults to 0 for legacy tokens without `ver`. */
  tokenVersion: number;
}

export async function issueSessionToken(
  env: AppEnv['Bindings'],
  userId: string,
  tokenVersion = 0,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return sign(
    {
      sub: userId,
      ver: tokenVersion,
      iat: now,
      exp: now + tokenTtlSeconds(env),
    },
    authSecret(env),
    'HS256',
  );
}

export async function verifySessionPayload(
  env: AppEnv['Bindings'],
  token: string,
): Promise<SessionPayload | null> {
  try {
    const payload = await verify(token, authSecret(env), 'HS256');
    if (typeof payload.sub !== 'string') return null;
    const ver = typeof payload.ver === 'number' && Number.isInteger(payload.ver) ? payload.ver : 0;
    return { userId: payload.sub, tokenVersion: ver };
  } catch {
    return null;
  }
}

export async function verifySessionToken(
  env: AppEnv['Bindings'],
  token: string,
): Promise<string | null> {
  const payload = await verifySessionPayload(env, token);
  return payload ? payload.userId : null;
}

/**
 * When backed by a live D1 binding, verify that the token's version matches
 * the user's current `token_version` and that the account is not disabled.
 */
async function isTokenVersionActive(
  env: AppEnv['Bindings'],
  payload: SessionPayload,
): Promise<boolean> {
  if (typeof env.DB?.prepare !== 'function') return true;
  try {
    const db = createDb(env);
    const [row] = await db
      .select({ tokenVersion: users.tokenVersion, disabledAt: users.disabledAt })
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);
    if (!row || row.disabledAt !== null) return false;
    return row.tokenVersion === payload.tokenVersion;
  } catch {
    // Allow graceful degradation if latest migration has not yet been applied
    return true;
  }
}

/** Guards routes that require a valid session token (used for legacy link-email / logout). */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = token ? await verifySessionPayload(c.env, token) : null;
  if (!payload || !(await isTokenVersionActive(c.env, payload))) {
    return c.json({ error: 'unauthorized' }, 401);
  }
  c.set('userId', payload.userId);
  await next();
});

/**
 * Guards write/interaction routes (creating cats/planets, sending starlight,
 * commenting, following). Rejects unauthenticated guests (401), disabled accounts
 * (403 account_disabled), and legacy anonymous accounts without an email (403).
 */
export const requireRegisteredUser = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = token ? await verifySessionPayload(c.env, token) : null;
  if (!payload) {
    return c.json({ error: 'unauthorized' }, 401);
  }

  if (typeof c.env.DB?.prepare === 'function') {
    const db = createDb(c.env);
    const [row] = await db
      .select({
        email: users.email,
        tokenVersion: users.tokenVersion,
        disabledAt: users.disabledAt,
      })
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1);
    if (!row || row.tokenVersion !== payload.tokenVersion) {
      return c.json({ error: 'unauthorized' }, 401);
    }
    if (row.disabledAt !== null) {
      return c.json({ error: 'account_disabled' }, 403);
    }
    if (!row.email) {
      return c.json({ error: 'not_registered' }, 403);
    }
  }

  c.set('userId', payload.userId);
  await next();
});

/**
 * Guards `/admin/*` endpoints. Requires a valid, active, registered user whose
 * DB `role === 'admin'` OR whose email is in the `ADMIN_EMAILS` env allowlist.
 */
export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = token ? await verifySessionPayload(c.env, token) : null;
  if (!payload) {
    return c.json({ error: 'unauthorized' }, 401);
  }

  if (typeof c.env.DB?.prepare !== 'function') {
    return c.json({ error: 'admin_required' }, 403);
  }

  const db = createDb(c.env);
  const [row] = await db
    .select({
      email: users.email,
      role: users.role,
      tokenVersion: users.tokenVersion,
      disabledAt: users.disabledAt,
    })
    .from(users)
    .where(eq(users.id, payload.userId))
    .limit(1);

  if (!row || row.tokenVersion !== payload.tokenVersion) {
    return c.json({ error: 'unauthorized' }, 401);
  }
  if (row.disabledAt !== null) {
    return c.json({ error: 'account_disabled' }, 403);
  }
  const hasAdmin = Boolean(row.email) && (row.role === 'admin' || isAdminEmail(c.env, row.email));
  if (!hasAdmin) {
    return c.json({ error: 'admin_required' }, 403);
  }

  c.set('userId', payload.userId);
  await next();
});

/** Optional identity: sets userId when a valid, non-revoked token is present, never rejects. */
export const optionalUser = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const payload = token ? await verifySessionPayload(c.env, token) : null;
  if (payload && (await isTokenVersionActive(c.env, payload))) {
    c.set('userId', payload.userId);
  }
  await next();
});
