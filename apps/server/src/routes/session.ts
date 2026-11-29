import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { eq } from 'drizzle-orm';
import {
  LoginRequestSchema,
  RegisterRequestSchema,
  SessionBootstrapSchema,
  SessionResponseSchema,
  SessionUserSchema,
  type SessionUser,
} from '@cat-planet/shared';
import { issueSessionToken, verifySessionToken } from '../auth';
import { hashPassword, verifyPassword } from '../auth/password';
import { ensureUniqueHandle } from '../auth/handle';
import { rateLimit } from '../middleware/rateLimit';
import { createDb } from '../db';
import { users } from '../db/schema';
import type { Context } from 'hono';
import type { AppEnv } from '../env';

function toSessionUser(row: typeof users.$inferSelect): SessionUser {
  return SessionUserSchema.parse({
    id: row.id,
    displayName: row.displayName,
    createdAt: new Date(row.createdAt).toISOString(),
    email: row.email ?? null,
    handle: row.handle ?? null,
    registered: row.email !== null,
    handleChanged: row.handleChanged === 1,
  });
}

async function respondWithToken(
  c: Context<AppEnv>,
  userId: string,
  user: SessionUser,
) {
  const token = await issueSessionToken(c.env, userId);
  return c.json(SessionResponseSchema.parse({ token, user }));
}

/**
 * POST /session — anonymous identity bootstrap.
 * With a valid Bearer token: returns the existing user + a refreshed token.
 * Without: creates a user row and issues a token.
 */
export const sessionRoute = new Hono<AppEnv>()
  .post(
    '/',
    zValidator('json', SessionBootstrapSchema.optional()),
    async (c) => {
      const body = c.req.valid('json') ?? {};
      const db = createDb(c.env);
      const now = Date.now();

      const header = c.req.header('Authorization') ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      const existingId = token ? await verifySessionToken(c.env, token) : null;

      if (existingId) {
        const [row] = await db.select().from(users).where(eq(users.id, existingId)).limit(1);
        if (!row) return c.json({ error: 'unknown_user' }, 401);
        return respondWithToken(c, row.id, toSessionUser(row));
      }

      const userId = crypto.randomUUID();
      const displayName = body.displayName?.trim() || 'Traveler';
      await db.insert(users).values({ id: userId, displayName, createdAt: now });
      const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      return respondWithToken(c, userId, toSessionUser(row));
    },
  )

  /**
   * POST /session/register — create a registered account from scratch.
   */
  .post(
    '/register',
    rateLimit(10, 60_000),
    zValidator('json', RegisterRequestSchema),
    async (c) => {
      const { email, password, displayName } = c.req.valid('json');
      const db = createDb(c.env);
      const emailNorm = email.toLowerCase().trim();

      const [existing] = await db.select().from(users).where(eq(users.email, emailNorm)).limit(1);
      if (existing) return c.json({ error: 'email_taken' }, 409);

      const userId = crypto.randomUUID();
      const name = displayName?.trim() || emailNorm.split('@')[0]!.slice(0, 30);
      const handle = await ensureUniqueHandle(db, displayName?.trim() || emailNorm.split('@')[0]!);
      const passwordHash = await hashPassword(
        password,
        Number(c.env.AUTH_PBKDF2_ITERATIONS) || undefined,
      );
      const now = Date.now();

      await db.insert(users).values({
        id: userId,
        displayName: name,
        createdAt: now,
        email: emailNorm,
        passwordHash,
        handle,
        handleChanged: 0,
      });

      const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      return respondWithToken(c, userId, toSessionUser(row));
    },
  )

  /**
   * POST /session/login — email + password. Identical error for unknown
   * email and wrong password so accounts cannot be enumerated.
   */
  .post(
    '/login',
    rateLimit(10, 60_000),
    zValidator('json', LoginRequestSchema),
    async (c) => {
      const { email, password } = c.req.valid('json');
      const db = createDb(c.env);
      const emailNorm = email.toLowerCase().trim();

      const [row] = await db.select().from(users).where(eq(users.email, emailNorm)).limit(1);
      if (!row || !row.passwordHash) return c.json({ error: 'invalid_credentials' }, 401);
      if (!(await verifyPassword(password, row.passwordHash))) {
        return c.json({ error: 'invalid_credentials' }, 401);
      }
      return respondWithToken(c, row.id, toSessionUser(row));
    },
  );
