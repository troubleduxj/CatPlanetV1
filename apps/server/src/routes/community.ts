import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, desc, eq, lt, or, sql } from 'drizzle-orm';
import { FeedPlanetSchema, FeedQuerySchema, LikeResponseSchema, type FeedPlanet } from '@cat-planet/shared';
import { optionalUser, requireUser } from '../auth';
import { createDb } from '../db';
import { cats, likes, planets, users } from '../db/schema';
import type { AppEnv } from '../env';
import { thumbnailUrl } from '../thumbs';

type CursorParts = string[];

function encodeCursor(parts: CursorParts): string {
  return btoa(parts.join('|')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeCursor(cursor: string): CursorParts | null {
  try {
    const b64 = cursor.replace(/-/g, '+').replace(/_/g, '/');
    return atob(b64).split('|');
  } catch {
    return null;
  }
}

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

      const conds = [];
      if (q.theme !== 'all') {
        // config is a JSON column; filter on its theme field
        conds.push(sql`json_extract(${planets.config}, '$.theme') = ${q.theme}`);
      }

      const cursor = q.cursor ? decodeCursor(q.cursor) : null;
      if (cursor) {
        if (q.sort === 'latest' && cursor.length === 2) {
          const [createdAt, id] = cursor;
          const ts = Number(createdAt);
          if (!Number.isFinite(ts)) return c.json({ error: 'bad_cursor' }, 400);
          conds.push(or(lt(planets.createdAt, ts), and(eq(planets.createdAt, ts), lt(planets.id, id))));
        } else if (q.sort === 'hot' && cursor.length === 3) {
          const [likeCount, createdAt, id] = cursor;
          const [lc, ts] = [Number(likeCount), Number(createdAt)];
          if (!Number.isFinite(lc) || !Number.isFinite(ts)) return c.json({ error: 'bad_cursor' }, 400);
          conds.push(
            or(
              lt(planets.likeCount, lc),
              and(
                eq(planets.likeCount, lc),
                or(
                  lt(planets.createdAt, ts),
                  and(eq(planets.createdAt, ts), lt(planets.id, id)),
                ),
              ),
            ),
          );
        } else {
          return c.json({ error: 'bad_cursor' }, 400);
        }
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
        catName: cats.name,
        catPreset: cats.presetId,
        config: planets.config,
        thumbnailKey: planets.thumbnailKey,
        likeCount: planets.likeCount,
        createdAt: planets.createdAt,
      };

      const rows = meId
        ? await db
            .select({ ...baseSelect, likedByMe: likes.userId })
            .from(planets)
            .innerJoin(users, eq(planets.userId, users.id))
            .innerJoin(cats, eq(planets.catId, cats.id))
            .leftJoin(likes, and(eq(likes.planetId, planets.id), eq(likes.userId, meId)))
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
          ).map((r) => ({ ...r, likedByMe: null as string | null }));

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
            creator: { id: r.creatorId, displayName: r.creatorName },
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

  /* ---------- likes ---------- */
  .post('/planets/:id/like', requireUser, async (c) => {
    const planetId = c.req.param('id');
    const userId = c.get('userId');
    const db = createDb(c.env);
    const [planet] = await db.select().from(planets).where(eq(planets.id, planetId)).limit(1);
    if (!planet) return c.json({ error: 'not_found' }, 404);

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
  .delete('/planets/:id/like', requireUser, async (c) => {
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
  });
