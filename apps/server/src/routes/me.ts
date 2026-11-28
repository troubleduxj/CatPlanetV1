import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { eq } from 'drizzle-orm';
import { UpdateMeRequestSchema } from '@cat-planet/shared';
import { requireUser } from '../auth';
import { createDb } from '../db';
import { users } from '../db/schema';
import type { AppEnv } from '../env';

export const meRoute = new Hono<AppEnv>()
  .use(requireUser)
  .get('/', async (c) => {
    const db = createDb(c.env);
    const [row] = await db.select().from(users).where(eq(users.id, c.get('userId'))).limit(1);
    if (!row) return c.json({ error: 'unknown_user' }, 401);
    return c.json({
      id: row.id,
      displayName: row.displayName,
      createdAt: new Date(row.createdAt).toISOString(),
    });
  })
  .patch('/', zValidator('json', UpdateMeRequestSchema), async (c) => {
    const { displayName } = c.req.valid('json');
    const userId = c.get('userId');
    const db = createDb(c.env);
    await db.update(users).set({ displayName }).where(eq(users.id, userId));
    return c.json({ id: userId, displayName });
  });
