import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { eq, sql } from 'drizzle-orm';
import {
  ChangePasswordRequestSchema,
  LinkEmailRequestSchema,
  SessionResponseSchema,
  SessionUserSchema,
  UpdateHandleRequestSchema,
  UpdateMeRequestSchema,
  type SessionUser,
} from '@cat-planet/shared';
import { issueSessionToken, requireRegisteredUser, requireUser } from '../auth';
import { hashPassword, verifyPassword } from '../auth/password';
import { ensureUniqueHandle } from '../auth/handle';
import { rateLimit } from '../middleware/rateLimit';
import { createDb } from '../db';
import { users } from '../db/schema';
import { isAdminEmail, type AppEnv } from '../env';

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

export const meRoute = new Hono<AppEnv>()
  .use(requireUser)
  .get('/', async (c) => {
    const db = createDb(c.env);
    const [row] = await db.select().from(users).where(eq(users.id, c.get('userId'))).limit(1);
    if (!row) return c.json({ error: 'unknown_user' }, 401);
    return c.json(toSessionUser(c.env, row));
  })
  .patch('/', requireRegisteredUser, zValidator('json', UpdateMeRequestSchema), async (c) => {
    const userId = c.get('userId');
    const { displayName, bio } = c.req.valid('json');
    const db = createDb(c.env);

    const patch: Partial<typeof users.$inferInsert> = {};
    if (displayName !== undefined) patch.displayName = displayName;
    if (bio !== undefined) patch.bio = bio;
    if (Object.keys(patch).length > 0) {
      await db.update(users).set(patch).where(eq(users.id, userId));
    }
    const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!row) return c.json({ error: 'unknown_user' }, 401);
    return c.json(toSessionUser(c.env, row));
  })

  /**
   * PATCH /me/handle — claim or change the profile address, exactly once.
   */
  .patch('/handle', requireRegisteredUser, zValidator('json', UpdateHandleRequestSchema), async (c) => {
    const userId = c.get('userId');
    const { handle } = c.req.valid('json');
    const db = createDb(c.env);

    const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!row) return c.json({ error: 'unknown_user' }, 401);
    if (row.handleChanged === 1) return c.json({ error: 'handle_locked' }, 403);

    const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.handle, handle)).limit(1);
    if (taken && taken.id !== userId) return c.json({ error: 'handle_taken' }, 409);

    await db.update(users).set({ handle, handleChanged: 1 }).where(eq(users.id, userId));
    return c.json({ id: userId, handle });
  })

  /**
   * POST /me/link-email — upgrade an anonymous account in place.
   * Planets, likes and follows stay attached: the user.id never changes.
   */
  .post('/link-email', rateLimit(10, 60_000), zValidator('json', LinkEmailRequestSchema), async (c) => {
    const userId = c.get('userId');
    const { email, password } = c.req.valid('json');
    const db = createDb(c.env);
    const emailNorm = email.toLowerCase().trim();

    const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    if (!row) return c.json({ error: 'unknown_user' }, 401);
    if (row.email) return c.json({ error: 'already_linked' }, 409);

    const [taken] = await db.select().from(users).where(eq(users.email, emailNorm)).limit(1);
    if (taken) return c.json({ error: 'email_taken' }, 409);

    const passwordHash = await hashPassword(
      password,
      Number(c.env.AUTH_PBKDF2_ITERATIONS) || undefined,
    );
    const handle = row.handle ?? (await ensureUniqueHandle(db, row.displayName));
    await db
      .update(users)
      .set({ email: emailNorm, passwordHash, handle })
      .where(eq(users.id, userId));

    const [updated] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
    return c.json(toSessionUser(c.env, updated));
  })

  /**
   * POST /me/logout-all — increment tokenVersion to immediately revoke all active JWTs.
   */
  .post('/logout-all', async (c) => {
    const userId = c.get('userId');
    const db = createDb(c.env);
    await db
      .update(users)
      .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
      .where(eq(users.id, userId));
    return c.json({ ok: true });
  })

  /**
   * POST /me/change-password — verify current password, update hash, revoke all old
   * sessions, and return a fresh session token for the current device.
   */
  .post(
    '/change-password',
    requireRegisteredUser,
    rateLimit(5, 15 * 60_000),
    zValidator('json', ChangePasswordRequestSchema),
    async (c) => {
      const userId = c.get('userId');
      const { currentPassword, newPassword } = c.req.valid('json');
      const db = createDb(c.env);

      const [row] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!row || !row.passwordHash) return c.json({ error: 'not_registered' }, 403);
      if (!(await verifyPassword(currentPassword, row.passwordHash))) {
        return c.json({ error: 'invalid_credentials' }, 401);
      }

      const passwordHash = await hashPassword(
        newPassword,
        Number(c.env.AUTH_PBKDF2_ITERATIONS) || undefined,
      );
      await db
        .update(users)
        .set({ passwordHash, tokenVersion: sql`${users.tokenVersion} + 1` })
        .where(eq(users.id, userId));

      const [updated] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      const token = await issueSessionToken(c.env, updated.id, updated.tokenVersion);
      return c.json(SessionResponseSchema.parse({ token, user: toSessionUser(c.env, updated) }));
    },
  );
