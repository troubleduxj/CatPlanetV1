import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { sessionRoute } from './routes/session';
import { meRoute } from './routes/me';
import { catsRoute } from './routes/cats';
import { myPlanetsRoute } from './routes/myPlanets';
import { communityRoute } from './routes/community';
import { profileRoute } from './routes/profile';
import { adminRoute } from './routes/admin';
import type { AppEnv } from './env';

const app = new Hono<AppEnv>();

/* Baseline security headers on all API responses */
app.use('*', async (c, next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
});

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
app.route('/me/cats', catsRoute);
app.route('/me/planets', myPlanetsRoute);
app.route('/', communityRoute);
app.route('/', profileRoute);
app.route('/admin', adminRoute);

/* R2 bucket binding exercised in M3 (thumbnails). D1 migrations: `pnpm --filter @cat-planet/server db:migrate:local` */

app.notFound((c) => c.json({ error: 'not_found' }, 404));
app.onError((err, c) => {
  console.error('unhandled', err);
  return c.json({ error: 'internal_error' }, 500);
});

export default app;
