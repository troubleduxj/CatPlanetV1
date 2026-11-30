import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import {
  ForgotPasswordRequestSchema,
  LoginRequestSchema,
  RegisterRequestSchema,
  ResetPasswordRequestSchema,
  SessionBootstrapSchema,
  SessionResponseSchema,
  SessionUserSchema,
  type SessionUser,
} from '@cat-planet/shared';
import { issueSessionToken, verifySessionPayload } from '../auth';
import { hashPassword, verifyPassword } from '../auth/password';
import { ensureUniqueHandle } from '../auth/handle';
import { generateResetToken, hashResetToken, sendPasswordResetEmail } from '../auth/mailer';
import { rateLimit } from '../middleware/rateLimit';
import { createDb } from '../db';
import { passwordResets, users } from '../db/schema';
import type { Context } from 'hono';
import { isAdminEmail, type AppEnv } from '../env';

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

function toSessionUser(env: AppEnv['Bindings'], row: typeof users.$inferSelect): SessionUser {
  const isAdmin =
    row.email !== null && (row.role === 'admin' || isAdminEmail(env, row.email));
  return SessionUserSchema.parse({
    id: row.id,
    displayName: row.displayName,
    createdAt: new Date(row.createdAt).toISOString(),
    email: row.email ?? null,
    handle: row.handle ?? null,
    registered: row.email !== null,
    handleChanged: row.handleChanged === 1,
    role: isAdmin ? 'admin' : 'user',
  });
}

async function respondWithToken(
  c: Context<AppEnv>,
  userId: string,
  user: SessionUser,
  tokenVersion = 0,
) {
  const token = await issueSessionToken(c.env, userId, tokenVersion);
  return c.json(SessionResponseSchema.parse({ token, user }));
}

/**
 * POST /session — verify & refresh an existing session token.
 * Anonymous auto-creation is disabled so unauthenticated guests stay read-only
 * and cannot create spam rows in D1.
 */
export const sessionRoute = new Hono<AppEnv>()
  .post(
    '/',
    zValidator('json', SessionBootstrapSchema.optional()),
    async (c) => {
      const db = createDb(c.env);

      const header = c.req.header('Authorization') ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      const existing = token ? await verifySessionPayload(c.env, token) : null;
      if (!existing) {
        return c.json({ error: 'auth_required' }, 401);
      }

      const [row] = await db.select().from(users).where(eq(users.id, existing.userId)).limit(1);
      if (!row || row.tokenVersion !== existing.tokenVersion) {
        return c.json({ error: 'unknown_user' }, 401);
      }
      if (row.disabledAt !== null) {
        return c.json({ error: 'account_disabled' }, 403);
      }
      return respondWithToken(c, row.id, toSessionUser(c.env, row), row.tokenVersion);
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
      return respondWithToken(c, userId, toSessionUser(c.env, row));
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
      if (row.disabledAt !== null) {
        return c.json({ error: 'account_disabled' }, 403);
      }
      return respondWithToken(c, row.id, toSessionUser(c.env, row), row.tokenVersion);
    },
  )

  /**
   * POST /session/forgot-password — request a single-use password reset link.
   * Always returns 200 `{ ok: true }` so registered emails cannot be enumerated.
   */
  .post(
    '/forgot-password',
    rateLimit(5, 15 * 60_000),
    zValidator('json', ForgotPasswordRequestSchema),
    async (c) => {
      const { email } = c.req.valid('json');
      const db = createDb(c.env);
      const emailNorm = email.toLowerCase().trim();

      const [row] = await db.select().from(users).where(eq(users.email, emailNorm)).limit(1);
      if (row) {
        const rawToken = generateResetToken();
        const tokenHash = await hashResetToken(rawToken);
        const now = Date.now();
        await db.insert(passwordResets).values({
          id: crypto.randomUUID(),
          userId: row.id,
          tokenHash,
          expiresAt: now + RESET_TOKEN_TTL_MS,
          createdAt: now,
        });

        const webOrigin = (c.env.WEB_ORIGIN ?? 'http://localhost:5173').replace(/\/$/, '');
        const resetUrl = `${webOrigin}/login?reset=${encodeURIComponent(rawToken)}`;
        await sendPasswordResetEmail(c.env, { to: emailNorm, resetUrl });
      }

      return c.json({ ok: true });
    },
  )

  /**
   * POST /session/reset-password — consume a valid reset token, set a new password,
   * revoke all prior sessions via tokenVersion++, and issue a fresh session.
   */
  .post(
    '/reset-password',
    rateLimit(10, 15 * 60_000),
    zValidator('json', ResetPasswordRequestSchema),
    async (c) => {
      const { token, password } = c.req.valid('json');
      const db = createDb(c.env);
      const tokenHash = await hashResetToken(token);
      const now = Date.now();

      const [resetRow] = await db
        .select()
        .from(passwordResets)
        .where(
          and(
            eq(passwordResets.tokenHash, tokenHash),
            isNull(passwordResets.usedAt),
            gt(passwordResets.expiresAt, now),
          ),
        )
        .limit(1);

      if (!resetRow) return c.json({ error: 'invalid_or_expired_token' }, 400);

      const passwordHash = await hashPassword(
        password,
        Number(c.env.AUTH_PBKDF2_ITERATIONS) || undefined,
      );

      await db
        .update(passwordResets)
        .set({ usedAt: now })
        .where(eq(passwordResets.id, resetRow.id));

      await db
        .update(users)
        .set({
          passwordHash,
          tokenVersion: sql`${users.tokenVersion} + 1`,
        })
        .where(eq(users.id, resetRow.userId));

      const [updated] = await db.select().from(users).where(eq(users.id, resetRow.userId)).limit(1);
      if (!updated) return c.json({ error: 'unknown_user' }, 404);
      if (updated.disabledAt !== null) return c.json({ error: 'account_disabled' }, 403);
      return respondWithToken(c, updated.id, toSessionUser(c.env, updated), updated.tokenVersion);
    },
  );
