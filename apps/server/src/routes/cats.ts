import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { and, eq } from 'drizzle-orm';
import { SaveCatRequestSchema } from '@cat-planet/shared';
import { requireRegisteredUser } from '../auth';
import { rateLimit } from '../middleware/rateLimit';
import { createDb } from '../db';
import { cats } from '../db/schema';
import type { AppEnv } from '../env';

export const catsRoute = new Hono<AppEnv>()
  .use(requireRegisteredUser)
  .get('/', async (c) => {
    const db = createDb(c.env);
    const rows = await db
      .select()
      .from(cats)
      .where(eq(cats.userId, c.get('userId')))
      .orderBy(cats.createdAt);
    return c.json({
      cats: rows.map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type as 'real' | 'virtual',
        breed: r.breed ?? undefined,
        gender: (r.gender as 'male' | 'female' | 'unknown' | undefined) ?? undefined,
        birthday: r.birthday ?? undefined,
        personality: JSON.parse(r.personality) as string[],
        furColor: r.furColor ?? undefined,
        description: r.description ?? undefined,
        presetId: r.presetId,
        morph: r.morph ? (JSON.parse(r.morph) as Record<string, unknown>) : undefined,
        createdAt: new Date(r.createdAt).toISOString(),
      })),
    });
  })
  .put('/:id', rateLimit(30, 60_000), zValidator('json', SaveCatRequestSchema), async (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const body = c.req.valid('json');
    const db = createDb(c.env);
    const now = Date.now();

    const [existing] = await db.select().from(cats).where(eq(cats.id, id)).limit(1);
    if (existing && existing.userId !== userId) {
      return c.json({ error: 'forbidden' }, 403);
    }

    const values = {
      id,
      userId,
      name: body.name,
      type: body.type,
      breed: body.breed ?? null,
      gender: body.gender ?? null,
      birthday: body.birthday ?? null,
      personality: JSON.stringify(body.personality ?? []),
      furColor: body.furColor ?? null,
      description: body.description ?? null,
      presetId: body.presetId,
      morph: body.morph ? JSON.stringify(body.morph) : null,
      createdAt: existing?.createdAt ?? now,
    };

    if (existing) {
      await db.update(cats).set(values).where(eq(cats.id, id));
    } else {
      await db.insert(cats).values(values);
    }
    return c.json({ id });
  })
  .delete('/:id', async (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id');
    const db = createDb(c.env);
    // planets cascade via FK
    await db.delete(cats).where(and(eq(cats.id, id), eq(cats.userId, userId)));
    return c.json({ ok: true });
  });
