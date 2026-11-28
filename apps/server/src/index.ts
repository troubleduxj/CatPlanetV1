import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { sessionRoute } from './routes/session';
import { meRoute } from './routes/me';
import type { AppEnv } from './env';

const app = new Hono<AppEnv>();

/* CORS — local dev origins + any extra origins from vars */
app.use('*', async (c, next) => {
  const origins = (c.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://localhost:5180')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return cors({ origin: origins, allowHeaders: ['Content-Type', 'Authorization'], maxAge: 86400 })(
    c,
    next,
  );
});

app.get('/health', (c) => c.json({ ok: true, time: new Date().toISOString() }));

app.route('/session', sessionRoute);
app.route('/me', meRoute);

/* M3 will mount: /me/planets, /planets/feed, /planets/:id/like, thumbnails */

app.notFound((c) => c.json({ error: 'not_found' }, 404));
app.onError((err, c) => {
  console.error('unhandled', err);
  return c.json({ error: 'internal_error' }, 500);
});

export default app;
