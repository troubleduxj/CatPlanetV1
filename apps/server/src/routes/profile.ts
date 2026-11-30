import { Hono } from 'hono';
import { and, desc, eq, sql } from 'drizzle-orm';
import { FeedPlanetSchema, FollowListResponseSchema, ProfileResponseSchema } from '@cat-planet/shared';
import { optionalUser, requireRegisteredUser } from '../auth';
import { rateLimit } from '../middleware/rateLimit';
import { createDb } from '../db';
import { cats, follows, planets, users } from '../db/schema';
import type { AppEnv } from '../env';

const MAX_PUBLIC_PLANETS = 60;

async function counts(db: ReturnType<typeof createDb>, userId: string) {
  const [followers] = await db
    .select({ n: sql<number>`count(*)` })
    .from(follows)
    .where(eq(follows.followeeId, userId));
  const [following] = await db
    .select({ n: sql<number>`count(*)` })
    .from(follows)
    .where(eq(follows.followerId, userId));
  const [planetsN] = await db
    .select({ n: sql<number>`count(*)` })
    .from(planets)
    .where(and(eq(planets.userId, userId), eq(planets.visibility, 'public')));
  return {
    followers: Number(followers?.n ?? 0),
    following: Number(following?.n ?? 0),
    planetCount: Number(planetsN?.n ?? 0),
  };
}

/**
 * Public profile + the creator's public planets.
 * GET /u/:handle — anonymous viewing allowed (privacy: only public planets).
 */
export const profileRoute = new Hono<AppEnv>()
  .get('/u/:handle', optionalUser, async (c) => {
    const handle = c.req.param('handle').toLowerCase();
    const meId = c.get('userId') ?? null;
    const db = createDb(c.env);

    const [user] = await db.select().from(users).where(eq(users.handle, handle)).limit(1);
    if (!user) return c.json({ error: 'not_found' }, 404);

    const stats = await counts(db, user.id);
    const followedByMe = meId
      ? Boolean(
          (
            await db
              .select({ x: follows.followerId })
              .from(follows)
              .where(and(eq(follows.followerId, meId), eq(follows.followeeId, user.id)))
              .limit(1)
          )[0],
        )
      : null;

    const rows = await db
      .select({
        id: planets.id,
        name: planets.name,
        catName: cats.name,
        catPreset: cats.presetId,
        config: planets.config,
        thumbnailKey: planets.thumbnailKey,
        likeCount: planets.likeCount,
        createdAt: planets.createdAt,
      })
      .from(planets)
      .innerJoin(cats, eq(planets.catId, cats.id))
      .where(and(eq(planets.userId, user.id), eq(planets.visibility, 'public')))
      .orderBy(desc(planets.createdAt))
      .limit(MAX_PUBLIC_PLANETS);

    const items = rows.flatMap((r) => {
      try {
        return [
          FeedPlanetSchema.parse({
            id: r.id,
            name: r.name,
            creator: {
              id: user.id,
              displayName: user.displayName,
              handle: user.handle,
              followedByMe: followedByMe ?? false,
            },
            cat: { name: r.catName, presetId: r.catPreset },
            config: FeedPlanetSchema.shape.config.parse(JSON.parse(r.config)),
            thumbnailUrl: r.thumbnailKey
              ? new URL(`/thumbs/${r.thumbnailKey}`, c.req.url).toString()
              : '',
            likeCount: r.likeCount,
            likedByMe: false,
            createdAt: new Date(r.createdAt).toISOString(),
          }),
        ];
      } catch {
        return [];
      }
    });

    return c.json(
      ProfileResponseSchema.parse({
        profile: {
          id: user.id,
          displayName: user.displayName,
          handle: user.handle!,
          bio: user.bio ?? null,
          createdAt: new Date(user.createdAt).toISOString(),
          ...stats,
          followedByMe,
          isMe: meId === user.id,
        },
        planets: items,
      }),
    );
  })

  /* ---------- follow / unfollow (registered users only) ---------- */
  .post(
    '/u/:handle/follow',
    requireRegisteredUser,
    rateLimit(30, 60_000),
    async (c) => {
      const handle = c.req.param('handle').toLowerCase();
      const meId = c.get('userId');
      const db = createDb(c.env);

      const [me] = await db.select().from(users).where(eq(users.id, meId)).limit(1);
      if (!me?.email) return c.json({ error: 'not_registered' }, 403);

      const [target] = await db.select().from(users).where(eq(users.handle, handle)).limit(1);
      if (!target) return c.json({ error: 'not_found' }, 404);
      if (target.id === meId) return c.json({ error: 'cannot_follow_self' }, 400);

      await db
        .insert(follows)
        .values({ followerId: meId, followeeId: target.id, createdAt: Date.now() })
        .onConflictDoNothing()
        .run();
      const stats = await counts(db, target.id);
      return c.json({ handle, following: true, followers: stats.followers });
    },
  )
  .delete('/u/:handle/follow', requireRegisteredUser, rateLimit(30, 60_000), async (c) => {
    const handle = c.req.param('handle').toLowerCase();
    const meId = c.get('userId');
    const db = createDb(c.env);

    const [target] = await db.select().from(users).where(eq(users.handle, handle)).limit(1);
    if (!target) return c.json({ error: 'not_found' }, 404);

    const del = await db
      .delete(follows)
      .where(and(eq(follows.followerId, meId), eq(follows.followeeId, target.id)))
      .run();
    const stats = await counts(db, target.id);
    void del;
    return c.json({ handle, following: false, followers: stats.followers });
  })

  /* ---------- my follow lists ---------- */
  .get('/me/following', requireRegisteredUser, async (c) => {
    const meId = c.get('userId');
    const db = createDb(c.env);
    const rows = await db
      .select({
        id: users.id,
        displayName: users.displayName,
        handle: users.handle,
      })
      .from(follows)
      .innerJoin(users, eq(follows.followeeId, users.id))
      .where(eq(follows.followerId, meId))
      .orderBy(desc(follows.createdAt));
    return c.json(
      FollowListResponseSchema.parse({
        users: rows.map((r) => ({ ...r, followedByMe: true })),
      }),
    );
  })
  .get('/me/followers', requireRegisteredUser, async (c) => {
    const meId = c.get('userId');
    const db = createDb(c.env);
    const [rows, myFollowingRows] = await Promise.all([
      db
        .select({
          id: users.id,
          displayName: users.displayName,
          handle: users.handle,
        })
        .from(follows)
        .innerJoin(users, eq(follows.followerId, users.id))
        .where(eq(follows.followeeId, meId))
        .orderBy(desc(follows.createdAt)),
      db
        .select({ followeeId: follows.followeeId })
        .from(follows)
        .where(eq(follows.followerId, meId)),
    ]);

    const followingSet = new Set(myFollowingRows.map((r) => r.followeeId));
    const rowsWithFlag = rows.map((r) => ({
      ...r,
      followedByMe: followingSet.has(r.id),
    }));
    return c.json(FollowListResponseSchema.parse({ users: rowsWithFlag }));
  });
