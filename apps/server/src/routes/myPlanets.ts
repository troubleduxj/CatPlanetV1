import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, eq } from 'drizzle-orm';
import { SavePlanetRequestSchema } from '@cat-planet/shared';
import { requireUser } from '../auth';
import { createDb } from '../db';
import { cats, planets } from '../db/schema';
import type { AppEnv } from '../env';
import { contentHash, decodeThumbnail, thumbnailUrl } from '../thumbs';

export const myPlanetsRoute = new Hono<AppEnv>()
  .use(requireUser)
  .get('/', async (c) => {
    const db = createDb(c.env);
    const rows = await db
      .select()
      .from(planets)
      .where(eq(planets.userId, c.get('userId')))
      .orderBy(planets.updatedAt);
    return c.json({
      planets: rows.map((r) => ({
        id: r.id,
        name: r.name,
        catId: r.catId,
        config: JSON.parse(r.config),
        thumbnailUrl: thumbnailUrl(r.thumbnailKey, c.req.url),
        likeCount: r.likeCount,
        createdAt: new Date(r.createdAt).toISOString(),
        updatedAt: new Date(r.updatedAt).toISOString(),
      })),
    });
  })
  .put('/:id', zValidator('json', SavePlanetRequestSchema), async (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = c.req.valid('json');
    const db = createDb(c.env);
    const now = Date.now();

    // ownership: cat must belong to the caller
    const [cat] = await db
      .select()
      .from(cats)
      .where(and(eq(cats.id, body.catId), eq(cats.userId, userId)))
      .limit(1);
    if (!cat) return c.json({ error: 'cat_not_found' }, 400);

    const [existing] = await db.select().from(planets).where(eq(planets.id, id)).limit(1);
    if (existing && existing.userId !== userId) {
      return c.json({ error: 'forbidden' }, 403);
    }

    // thumbnail → R2 (immutable content-hash key)
    let thumbnailKey = existing?.thumbnailKey ?? null;
    if (body.thumbnailDataUrl) {
      const decoded = decodeThumbnail(body.thumbnailDataUrl);
      if (!decoded) return c.json({ error: 'invalid_thumbnail' }, 400);
      const hash = await contentHash(decoded.bytes);
      const key = `${id}/${hash}.${decoded.ext}`;
      await c.env.THUMBNAILS.put(`thumbs/${key}`, decoded.bytes, {
        httpMetadata: { contentType: `image/${decoded.ext === 'jpg' ? 'jpeg' : decoded.ext}` },
      });
      thumbnailKey = key;
    }

    const values = {
      id,
      userId,
      name: body.name,
      catId: body.catId,
      config: JSON.stringify(body.config),
      thumbnailKey,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    if (existing) {
      await db.update(planets).set(values).where(eq(planets.id, id));
    } else {
      await db.insert(planets).values(values);
    }

    return c.json({ id, thumbnailUrl: thumbnailUrl(thumbnailKey, c.req.url) });
  })
  .delete('/:id', async (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const db = createDb(c.env);
    const [row] = await db
      .select()
      .from(planets)
      .where(and(eq(planets.id, id), eq(planets.userId, userId)))
      .limit(1);
    if (!row) return c.json({ error: 'not_found' }, 404);
    await db.delete(planets).where(eq(planets.id, id));
    if (row.thumbnailKey) await c.env.THUMBNAILS.delete(`thumbs/${row.thumbnailKey}`);
    return c.json({ ok: true });
  });
