import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import {
  AdminUpdateUserRequestSchema,
  AdminUserItemSchema,
  AdminUsersQuerySchema,
  AdminUsersResponseSchema,
  type AdminUserItem,
} from '@cat-planet/shared';
import { requireAdmin } from '../auth';
import { rateLimit } from '../middleware/rateLimit';
import { createDb } from '../db';
import { cats, comments, likes, planets, users } from '../db/schema';
import { isAdminEmail, parseAdminEmails, type AppEnv } from '../env';

function escapeLike(raw: string): string {
  return raw.replace(/[%_\\]/g, (ch) => `\\${ch}`);
}

export const adminRoute = new Hono<AppEnv>()
  .use(requireAdmin)
  .use(rateLimit(90, 60_000))

  /**
   * GET /admin/users — searchable, filterable, paginated user list + global summary stats.
   */
  .get('/users', zValidator('query', AdminUsersQuerySchema), async (c) => {
    const q = c.req.valid('query');
    const db = createDb(c.env);
    const envAdmins = parseAdminEmails(c.env.ADMIN_EMAILS);
    const envAdminList = [...envAdmins];

    // 1. Global summary counts
    const [summaryRow] = await db
      .select({
        totalUsers: sql<number>`count(*)`,
        registeredUsers: sql<number>`sum(case when ${users.email} is not null then 1 else 0 end)`,
        anonymousUsers: sql<number>`sum(case when ${users.email} is null then 1 else 0 end)`,
        disabledUsers: sql<number>`sum(case when ${users.disabledAt} is not null then 1 else 0 end)`,
        adminUsers:
          envAdminList.length > 0
            ? sql<number>`sum(case when ${users.email} is not null and (${users.role} = 'admin' or lower(${users.email}) in (${sql.join(
                envAdminList.map((e) => sql`${e}`),
                sql`, `,
              )})) then 1 else 0 end)`
            : sql<number>`sum(case when ${users.email} is not null and ${users.role} = 'admin' then 1 else 0 end)`,
      })
      .from(users);

    // 2. Build filter conditions
    const conds = [];
    if (q.status === 'registered') {
      conds.push(isNotNull(users.email));
    } else if (q.status === 'anonymous') {
      conds.push(isNull(users.email));
    } else if (q.status === 'disabled') {
      conds.push(isNotNull(users.disabledAt));
    } else if (q.status === 'admin') {
      if (envAdminList.length > 0) {
        conds.push(
          and(
            isNotNull(users.email),
            or(
              eq(users.role, 'admin'),
              sql`lower(${users.email}) in (${sql.join(
                envAdminList.map((e) => sql`${e}`),
                sql`, `,
              )})`,
            ),
          ),
        );
      } else {
        conds.push(and(isNotNull(users.email), eq(users.role, 'admin')));
      }
    }

    const search = q.q?.trim();
    if (search) {
      const pattern = `%${escapeLike(search.toLowerCase())}%`;
      conds.push(
        or(
          sql`lower(${users.displayName}) like ${pattern} escape '\\'`,
          sql`lower(coalesce(${users.email}, '')) like ${pattern} escape '\\'`,
          sql`lower(coalesce(${users.handle}, '')) like ${pattern} escape '\\'`,
          sql`lower(${users.id}) like ${pattern} escape '\\'`,
        ),
      );
    }

    const whereClause = conds.length > 0 ? and(...conds) : undefined;

    const [countRow] = await db
      .select({ n: sql<number>`count(*)` })
      .from(users)
      .where(whereClause);

    const total = Number(countRow?.n ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / q.limit));
    const page = Math.min(q.page, totalPages);
    const offset = (page - 1) * q.limit;

    const rows = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        email: users.email,
        handle: users.handle,
        bio: users.bio,
        role: users.role,
        disabledAt: users.disabledAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(whereClause)
      .orderBy(desc(users.createdAt), desc(users.id))
      .limit(q.limit)
      .offset(offset);

    const userIds = rows.map((r) => r.id);

    // 3. Batch-aggregate per-user counts with zero N+1 queries
    const catCounts = new Map<string, number>();
    const planetCounts = new Map<string, { total: number; pub: number }>();
    const commentCounts = new Map<string, number>();
    const likeCounts = new Map<string, number>();

    if (userIds.length > 0) {
      const [catRows, planetRows, commentRows, likeRows] = await Promise.all([
        db
          .select({ userId: cats.userId, n: sql<number>`count(*)` })
          .from(cats)
          .where(inArray(cats.userId, userIds))
          .groupBy(cats.userId),
        db
          .select({
            userId: planets.userId,
            total: sql<number>`count(*)`,
            pub: sql<number>`sum(case when ${planets.visibility} = 'public' then 1 else 0 end)`,
          })
          .from(planets)
          .where(inArray(planets.userId, userIds))
          .groupBy(planets.userId),
        db
          .select({ userId: comments.userId, n: sql<number>`count(*)` })
          .from(comments)
          .where(and(inArray(comments.userId, userIds), isNull(comments.deletedAt)))
          .groupBy(comments.userId),
        db
          .select({ userId: likes.userId, n: sql<number>`count(*)` })
          .from(likes)
          .where(inArray(likes.userId, userIds))
          .groupBy(likes.userId),
      ]);

      for (const r of catRows) catCounts.set(r.userId, Number(r.n ?? 0));
      for (const r of planetRows) {
        planetCounts.set(r.userId, { total: Number(r.total ?? 0), pub: Number(r.pub ?? 0) });
      }
      for (const r of commentRows) commentCounts.set(r.userId, Number(r.n ?? 0));
      for (const r of likeRows) likeCounts.set(r.userId, Number(r.n ?? 0));
    }

    const items: AdminUserItem[] = rows.map((r) => {
      const envAdmin = isAdminEmail(c.env, r.email);
      const effectiveRole: 'user' | 'admin' =
        r.email !== null && (r.role === 'admin' || envAdmin) ? 'admin' : 'user';
      const pStat = planetCounts.get(r.id);

      return AdminUserItemSchema.parse({
        id: r.id,
        displayName: r.displayName,
        email: r.email ?? null,
        handle: r.handle ?? null,
        bio: r.bio ?? null,
        role: effectiveRole,
        isEnvAdmin: envAdmin,
        registered: r.email !== null,
        disabled: r.disabledAt !== null,
        disabledAt: r.disabledAt !== null ? new Date(r.disabledAt).toISOString() : null,
        createdAt: new Date(r.createdAt).toISOString(),
        catCount: catCounts.get(r.id) ?? 0,
        planetCount: pStat?.total ?? 0,
        publicPlanetCount: pStat?.pub ?? 0,
        commentCount: commentCounts.get(r.id) ?? 0,
        likeCountGiven: likeCounts.get(r.id) ?? 0,
      });
    });

    return c.json(
      AdminUsersResponseSchema.parse({
        summary: {
          totalUsers: Number(summaryRow?.totalUsers ?? 0),
          registeredUsers: Number(summaryRow?.registeredUsers ?? 0),
          anonymousUsers: Number(summaryRow?.anonymousUsers ?? 0),
          disabledUsers: Number(summaryRow?.disabledUsers ?? 0),
          adminUsers: Number(summaryRow?.adminUsers ?? 0),
        },
        users: items,
        page,
        limit: q.limit,
        total,
        totalPages,
      }),
    );
  })

  /**
   * PATCH /admin/users/:id — update displayName, role, disabled state, or revoke sessions.
   */
  .patch('/users/:id', zValidator('json', AdminUpdateUserRequestSchema), async (c) => {
    const adminId = c.get('userId');
    const targetId = c.req.param('id');
    const body = c.req.valid('json');
    const db = createDb(c.env);

    const [target] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!target) return c.json({ error: 'not_found' }, 404);

    const targetIsEnvAdmin = isAdminEmail(c.env, target.email);

    if (targetId === adminId) {
      if (body.disabled === true || body.role === 'user') {
        return c.json({ error: 'cannot_modify_self' }, 400);
      }
    }
    if (targetIsEnvAdmin && (body.disabled === true || body.role === 'user')) {
      return c.json({ error: 'protected_admin' }, 403);
    }
    if (body.role === 'admin' && !target.email) {
      return c.json({ error: 'cannot_promote_anonymous' }, 400);
    }

    const patch: Record<string, unknown> = {};
    let shouldBumpVersion = Boolean(body.revokeSessions);

    if (body.displayName !== undefined) {
      patch.displayName = body.displayName;
    }
    if (body.role !== undefined) {
      patch.role = body.role;
    }
    if (body.disabled !== undefined) {
      patch.disabledAt = body.disabled ? Date.now() : null;
      if (body.disabled) shouldBumpVersion = true;
    }
    if (shouldBumpVersion) {
      patch.tokenVersion = sql`${users.tokenVersion} + 1`;
    }

    if (Object.keys(patch).length > 0) {
      await db.update(users).set(patch).where(eq(users.id, targetId));
    }

    const [updated] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!updated) return c.json({ error: 'not_found' }, 404);

    return c.json({
      ok: true,
      user: {
        id: updated.id,
        displayName: updated.displayName,
        role:
          updated.email !== null && (updated.role === 'admin' || isAdminEmail(c.env, updated.email))
            ? 'admin'
            : 'user',
        disabled: updated.disabledAt !== null,
        disabledAt: updated.disabledAt !== null ? new Date(updated.disabledAt).toISOString() : null,
      },
    });
  })

  /**
   * DELETE /admin/users/:id — permanently remove a user and their R2 thumbnails.
   */
  .delete('/users/:id', async (c) => {
    const adminId = c.get('userId');
    const targetId = c.req.param('id');
    const db = createDb(c.env);

    if (targetId === adminId) {
      return c.json({ error: 'cannot_delete_self' }, 400);
    }

    const [target] = await db.select().from(users).where(eq(users.id, targetId)).limit(1);
    if (!target) return c.json({ error: 'not_found' }, 404);

    if (isAdminEmail(c.env, target.email)) {
      return c.json({ error: 'protected_admin' }, 403);
    }

    // Best-effort cleanup of R2 planet thumbnails before cascading D1 deletion
    const thumbRows = await db
      .select({ thumbnailKey: planets.thumbnailKey })
      .from(planets)
      .where(and(eq(planets.userId, targetId), isNotNull(planets.thumbnailKey)));

    await db.delete(users).where(eq(users.id, targetId));

    if (typeof c.env.THUMBNAILS?.delete === 'function') {
      await Promise.all(
        thumbRows
          .map((r) => r.thumbnailKey)
          .filter((k): k is string => Boolean(k))
          .map((key) => c.env.THUMBNAILS.delete(`thumbs/${key}`).catch(() => undefined)),
      );
    }

    return c.json({ ok: true, id: targetId });
  });
