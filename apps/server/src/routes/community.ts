import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, desc, eq, lt, sql } from 'drizzle-orm';
import {
  FeedPlanetSchema,
  FeedQuerySchema,
  LikeResponseSchema,
  StarfieldQuerySchema,
  StarfieldResponseSchema,
  type FeedPlanet,
} from '@cat-planet/shared';
import { optionalUser, requireRegisteredUser } from '../auth';
import { rateLimit } from '../middleware/rateLimit';
import { createDb } from '../db';
import { cats, comments, follows, likes, planets, users } from '../db/schema';
import { CreateCommentRequestSchema, CommentSchema, type Comment } from '@cat-planet/shared';
import type { AppEnv } from '../env';
import { thumbnailUrl } from '../thumbs';
import { buildFeedCursorCondition, encodeCursor, parseFeedCursor } from './feedCursor';
import { mergeStarfieldRows } from './starfieldMix';

/**
 * GET /planets/feed — public. Supports `Authorization` (optional) so the
 * response can include `likedByMe`.
 */
export const communityRoute = new Hono<AppEnv>()
  .get(
    '/planets/feed',
    optionalUser,
    zValidator('query', FeedQuerySchema),
    async (c) => {
      const q = c.req.valid('query');
      const db = createDb(c.env);
      const meId = c.get('userId') ?? null;

      const conds = [eq(planets.visibility, 'public')];
      if (q.scope === 'following') {
        if (!meId) return c.json({ planets: [], nextCursor: undefined });
        conds.push(
          sql`${planets.userId} IN (SELECT followee_id FROM follows WHERE follower_id = ${meId})`,
        );
      }
      if (q.theme !== 'all') {
        // config is a JSON column; filter on its theme field
        conds.push(sql`json_extract(${planets.config}, '$.theme') = ${q.theme}`);
      }

      if (q.cursor) {
        const parsed = parseFeedCursor(q.sort, q.cursor);
        if (!parsed) return c.json({ error: 'bad_cursor' }, 400);
        const oc = buildFeedCursorCondition(parsed);
        if (oc) conds.push(oc);
      }

      const orderBy =
        q.sort === 'hot'
          ? [desc(planets.likeCount), desc(planets.createdAt), desc(planets.id)]
          : [desc(planets.createdAt), desc(planets.id)];

      const baseSelect = {
        id: planets.id,
        name: planets.name,
        creatorId: users.id,
        creatorName: users.displayName,
        creatorHandle: users.handle,
        catName: cats.name,
        catPreset: cats.presetId,
        config: planets.config,
        thumbnailKey: planets.thumbnailKey,
        likeCount: planets.likeCount,
        createdAt: planets.createdAt,
      };

      const followedJoin = meId
        ? and(eq(follows.followeeId, planets.userId), eq(follows.followerId, meId))
        : sql`1 = 0`;

      const rows = meId
        ? await db
            .select({ ...baseSelect, likedByMe: likes.userId, followedByMe: follows.followerId })
            .from(planets)
            .innerJoin(users, eq(planets.userId, users.id))
            .innerJoin(cats, eq(planets.catId, cats.id))
            .leftJoin(likes, and(eq(likes.planetId, planets.id), eq(likes.userId, meId)))
            .leftJoin(follows, followedJoin)
            .where(conds.length ? and(...conds) : undefined)
            .orderBy(...orderBy)
            .limit(q.limit + 1)
        : (
            await db
              .select(baseSelect)
              .from(planets)
              .innerJoin(users, eq(planets.userId, users.id))
              .innerJoin(cats, eq(planets.catId, cats.id))
              .where(conds.length ? and(...conds) : undefined)
              .orderBy(...orderBy)
              .limit(q.limit + 1)
          ).map((r) => ({ ...r, likedByMe: null as string | null, followedByMe: null as string | null }));

      const hasMore = rows.length > q.limit;
      const page = hasMore ? rows.slice(0, q.limit) : rows;

      const items: FeedPlanet[] = [];
      for (const r of page) {
        let config;
        try {
          config = FeedPlanetSchema.shape.config.parse(JSON.parse(r.config));
        } catch {
          continue; // skip malformed rows rather than failing the feed
        }
        items.push(
          FeedPlanetSchema.parse({
            id: r.id,
            name: r.name,
            creator: {
              id: r.creatorId,
              displayName: r.creatorName,
              handle: r.creatorHandle ?? null,
              followedByMe: Boolean(r.followedByMe),
            },
            cat: { name: r.catName, presetId: r.catPreset },
            config,
            thumbnailUrl: thumbnailUrl(r.thumbnailKey, c.req.url) ?? '',
            likeCount: r.likeCount,
            likedByMe: Boolean(r.likedByMe),
            createdAt: new Date(r.createdAt).toISOString(),
          }),
        );
      }

      const last = page[page.length - 1];
      const nextCursor = hasMore && last
        ? q.sort === 'hot'
          ? encodeCursor([String(last.likeCount), String(last.createdAt), last.id])
          : encodeCursor([String(last.createdAt), last.id])
        : undefined;

      return c.json({ planets: items, nextCursor });
    },
  )

  /**
   * GET /planets/starfield — curated blend of most-blessed & newly lit public
   * planets for the interactive 3D Cat Starfield on Landing & Explore.
   */
  .get(
    '/planets/starfield',
    optionalUser,
    zValidator('query', StarfieldQuerySchema),
    async (c) => {
      const q = c.req.valid('query');
      const db = createDb(c.env);
      const meId = c.get('userId') ?? null;

      const conds = [eq(planets.visibility, 'public')];
      if (q.scope === 'following') {
        if (!meId) return c.json(StarfieldResponseSchema.parse({ planets: [] }));
        conds.push(
          sql`${planets.userId} IN (SELECT followee_id FROM follows WHERE follower_id = ${meId})`,
        );
      }
      if (q.theme !== 'all') {
        conds.push(sql`json_extract(${planets.config}, '$.theme') = ${q.theme}`);
      }

      const baseSelect = {
        id: planets.id,
        name: planets.name,
        creatorId: users.id,
        creatorName: users.displayName,
        creatorHandle: users.handle,
        catName: cats.name,
        catPreset: cats.presetId,
        config: planets.config,
        thumbnailKey: planets.thumbnailKey,
        likeCount: planets.likeCount,
        createdAt: planets.createdAt,
      };

      const followedJoin = meId
        ? and(eq(follows.followeeId, planets.userId), eq(follows.followerId, meId))
        : sql`1 = 0`;

      const fetchSlice = async (
        orderBy: (typeof planets.likeCount | ReturnType<typeof desc>)[],
        sliceLimit: number,
      ) =>
        meId
          ? db
              .select({ ...baseSelect, likedByMe: likes.userId, followedByMe: follows.followerId })
              .from(planets)
              .innerJoin(users, eq(planets.userId, users.id))
              .innerJoin(cats, eq(planets.catId, cats.id))
              .leftJoin(likes, and(eq(likes.planetId, planets.id), eq(likes.userId, meId)))
              .leftJoin(follows, followedJoin)
              .where(and(...conds))
              .orderBy(...orderBy)
              .limit(sliceLimit)
          : (
              await db
                .select(baseSelect)
                .from(planets)
                .innerJoin(users, eq(planets.userId, users.id))
                .innerJoin(cats, eq(planets.catId, cats.id))
                .where(and(...conds))
                .orderBy(...orderBy)
                .limit(sliceLimit)
            ).map((r) => ({ ...r, likedByMe: null as string | null, followedByMe: null as string | null }));

      const popularCap = Math.min(120, Math.ceil(q.limit * 0.75) + 4);
      const recentCap = Math.min(120, Math.ceil(q.limit * 0.5) + 4);

      const [popularRows, recentRows] = await Promise.all([
        fetchSlice([desc(planets.likeCount), desc(planets.createdAt), desc(planets.id)], popularCap),
        fetchSlice([desc(planets.createdAt), desc(planets.id)], recentCap),
      ]);

      const merged = mergeStarfieldRows(popularRows, recentRows, q.limit);

      const items: FeedPlanet[] = [];
      for (const r of merged) {
        let config;
        try {
          config = FeedPlanetSchema.shape.config.parse(JSON.parse(r.config));
        } catch {
          continue;
        }
        items.push(
          FeedPlanetSchema.parse({
            id: r.id,
            name: r.name,
            creator: {
              id: r.creatorId,
              displayName: r.creatorName,
              handle: r.creatorHandle ?? null,
              followedByMe: Boolean(r.followedByMe),
            },
            cat: { name: r.catName, presetId: r.catPreset },
            config,
            thumbnailUrl: thumbnailUrl(r.thumbnailKey, c.req.url) ?? '',
            likeCount: r.likeCount,
            likedByMe: Boolean(r.likedByMe),
            createdAt: new Date(r.createdAt).toISOString(),
          }),
        );
      }

      if (!meId) {
        c.header('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      } else {
        c.header('Cache-Control', 'private, no-store');
      }

      return c.json(StarfieldResponseSchema.parse({ planets: items }));
    },
  )

  /* ---------- likes (registered logged-in users only + rate-limited) ---------- */
  .post('/planets/:id/like', requireRegisteredUser, rateLimit(30, 60_000), async (c) => {
    const planetId = c.req.param('id');
    const userId = c.get('userId');
    const db = createDb(c.env);
    const [planet] = await db.select().from(planets).where(eq(planets.id, planetId)).limit(1);
    if (!planet || planet.visibility !== 'public') return c.json({ error: 'not_found' }, 404);

    const ins = await db
      .insert(likes)
      .values({ planetId, userId, createdAt: Date.now() })
      .onConflictDoNothing()
      .run();
    if ((ins.meta.changes ?? 0) === 1) {
      await db
        .update(planets)
        .set({ likeCount: sql`${planets.likeCount} + 1` })
        .where(eq(planets.id, planetId));
    }
    const [row] = await db
      .select({ likeCount: planets.likeCount })
      .from(planets)
      .where(eq(planets.id, planetId))
      .limit(1);
    return c.json(LikeResponseSchema.parse({ planetId, likeCount: row.likeCount, likedByMe: true }));
  })
  .delete('/planets/:id/like', requireRegisteredUser, rateLimit(30, 60_000), async (c) => {
    const planetId = c.req.param('id');
    const userId = c.get('userId');
    const db = createDb(c.env);
    const del = await db
      .delete(likes)
      .where(and(eq(likes.planetId, planetId), eq(likes.userId, userId)))
      .run();
    if ((del.meta.changes ?? 0) === 1) {
      await db
        .update(planets)
        .set({ likeCount: sql`max(0, ${planets.likeCount} - 1)` })
        .where(eq(planets.id, planetId));
    }
    const [row] = await db
      .select({ likeCount: planets.likeCount })
      .from(planets)
      .where(eq(planets.id, planetId))
      .limit(1);
    if (!row) return c.json({ error: 'not_found' }, 404);
    return c.json(LikeResponseSchema.parse({ planetId, likeCount: row.likeCount, likedByMe: false }));
  })

  /* ---------- public thumbnails ---------- */
  .get('/thumbs/*', async (c) => {
    const key = c.req.path.replace(/^\/thumbs\//, '');
    if (!key || key.includes('..')) return c.json({ error: 'not_found' }, 404);
    const obj = await c.env.THUMBNAILS.get(`thumbs/${key}`);
    if (!obj) return c.json({ error: 'not_found' }, 404);
    const headers = new Headers();
    headers.set('Content-Type', obj.httpMetadata?.contentType ?? 'image/jpeg');
    headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    return new Response(obj.body, { headers });
  })

  /* ---------- comments (public planets; registered users only) ---------- */
  .get('/planets/:id/comments', optionalUser, async (c) => {
    const planetId = c.req.param('id');
    const meId = c.get('userId') ?? null;
    const cursor = c.req.query('cursor');
    const limit = Math.min(Number(c.req.query('limit') ?? 30) || 30, 50);
    const db = createDb(c.env);

    const [planet] = await db.select().from(planets).where(eq(planets.id, planetId)).limit(1);
    if (!planet || planet.visibility !== 'public') return c.json({ error: 'not_found' }, 404);

    const conds = [eq(comments.planetId, planetId)];
    if (cursor) {
      const ts = Number(cursor);
      if (!Number.isFinite(ts)) return c.json({ error: 'bad_cursor' }, 400);
      conds.push(lt(comments.createdAt, ts));
    }

    const rows = await db
      .select({
        id: comments.id,
        body: comments.body,
        createdAt: comments.createdAt,
        deletedAt: comments.deletedAt,
        authorId: users.id,
        authorName: users.displayName,
        authorHandle: users.handle,
      })
      .from(comments)
      .innerJoin(users, eq(comments.userId, users.id))
      .where(and(...conds))
      .orderBy(desc(comments.createdAt))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    const items: Comment[] = page.map((r) => {
      const deleted = r.deletedAt !== null;
      return CommentSchema.parse({
        id: r.id,
        body: deleted ? '' : r.body,
        createdAt: new Date(r.createdAt).toISOString(),
        deleted,
        author: {
          id: deleted ? '' : r.authorId,
          displayName: r.authorName,
          handle: r.authorHandle,
        },
        canDelete:
          !deleted && meId !== null && (meId === r.authorId || meId === planet.userId),
      });
    });

    const last = page[page.length - 1];
    return c.json({
      comments: items,
      nextCursor: hasMore && last ? String(last.createdAt) : undefined,
    });
  })

  .post(
    '/planets/:id/comments',
    requireRegisteredUser,
    rateLimit(15, 60_000),
    zValidator('json', CreateCommentRequestSchema),
    async (c) => {
      const planetId = c.req.param('id');
      const userId = c.get('userId');
      const { body } = c.req.valid('json');
      const db = createDb(c.env);

      const [planet] = await db.select().from(planets).where(eq(planets.id, planetId)).limit(1);
      if (!planet || planet.visibility !== 'public') return c.json({ error: 'not_found' }, 404);

      // registered-only gate (decision #2)
      const [me] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (!me?.email) return c.json({ error: 'not_registered' }, 403);

      // per-user daily limit on this planet
      const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
      const recent = await db
        .select({ n: sql<number>`count(*)` })
        .from(comments)
        .where(
          and(
            eq(comments.planetId, planetId),
            eq(comments.userId, userId),
            sql`${comments.createdAt} > ${dayAgo}`,
          ),
        );
      if (Number(recent[0]?.n ?? 0) >= 10) return c.json({ error: 'rate_limited' }, 429);

      const id = crypto.randomUUID();
      await db.insert(comments).values({ id, planetId, userId, body, createdAt: Date.now() });

      return c.json({
        id,
        body,
        createdAt: new Date().toISOString(),
        deleted: false,
        author: { id: me.id, displayName: me.displayName, handle: me.handle ?? null },
        canDelete: true,
      });
    },
  )

  .delete('/comments/:id', requireRegisteredUser, async (c) => {
    const commentId = c.req.param('id');
    const userId = c.get('userId');
    const db = createDb(c.env);

    const [row] = await db.select().from(comments).where(eq(comments.id, commentId)).limit(1);
    if (!row || row.deletedAt) return c.json({ error: 'not_found' }, 404);

    const [planet] = await db.select().from(planets).where(eq(planets.id, row.planetId)).limit(1);
    const allowed = row.userId === userId || planet?.userId === userId;
    if (!allowed) return c.json({ error: 'forbidden' }, 403);

    await db.update(comments).set({ deletedAt: Date.now() }).where(eq(comments.id, commentId));
    return c.json({ ok: true });
  });

