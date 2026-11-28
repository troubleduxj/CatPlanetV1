import { createMiddleware } from 'hono/factory';
import { sign, verify } from 'hono/jwt';
import type { AppEnv } from './env';
import { authSecret } from './env';

const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 365; // one year; clients refresh on 401

export async function issueSessionToken(env: AppEnv['Bindings'], userId: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return sign(
    {
      sub: userId,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    },
    authSecret(env),
    'HS256',
  );
}

export async function verifySessionToken(
  env: AppEnv['Bindings'],
  token: string,
): Promise<string | null> {
  try {
    const payload = await verify(token, authSecret(env), 'HS256');
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

/** Guards routes that require an anonymous-but-real identity. */
export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const userId = token ? await verifySessionToken(c.env, token) : null;
  if (!userId) {
    return c.json({ error: 'unauthorized' }, 401);
  }
  c.set('userId', userId);
  await next();
});

/** Optional identity: sets userId when a valid token is present, never rejects. */
export const optionalUser = createMiddleware<AppEnv>(async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const userId = token ? await verifySessionToken(c.env, token) : null;
  if (userId) c.set('userId', userId);
  await next();
});
