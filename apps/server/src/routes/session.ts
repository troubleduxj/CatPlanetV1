import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { eq } from 'drizzle-orm';
import { SessionBootstrapSchema, SessionResponseSchema } from '@cat-planet/shared';
import type { AppEnv } from '../env';
import { issueSessionToken, verifySessionToken } from '../auth';
import { createDb } from '../db';
import { users } from '../db/schema';

/**
 * POST /session — anonymous identity bootstrap.
 * With a valid Bearer token: returns the existing user + a refreshed token.
 * Without: creates a user row and issues a token.
 */
export const sessionRoute = new Hono<AppEnv>().post(
  '/',
  zValidator('json', SessionBootstrapSchema.optional()),
  async (c) => {
    const body = c.req.valid('json') ?? {};
    const db = createDb(c.env);
    const now = Date.now();

    // Returning visitor?
    const header = c.req.header('Authorization') ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const existingId = token ? await verifySessionToken(c.env, token) : null;

    let userId: string;
    let displayName: string;
    let createdAt: string;

    if (existingId) {
      const [row] = await db.select().from(users).where(eq(users.id, existingId)).limit(1);
      if (!row) return c.json({ error: 'unknown_user' }, 401);
      userId = row.id;
      displayName = row.displayName;
      createdAt = new Date(row.createdAt).toISOString();
    } else {
      userId = crypto.randomUUID();
      displayName = body.displayName?.trim() || 'Traveler';
      await db.insert(users).values({ id: userId, displayName, createdAt: now });
      createdAt = new Date(now).toISOString();
    }

    const newToken = await issueSessionToken(c.env, userId);
    const response = SessionResponseSchema.parse({
      token: newToken,
      user: { id: userId, displayName, createdAt },
    });
    return c.json(response);
  },
);
