# Deploying Cat Planet

The stack is Cloudflare-native: **Workers** (API) + **D1** (SQLite) + **R2** (thumbnails)
+ any static host for the web bundle. Everything below runs in the free tier.

## 0. Prerequisites

```bash
npm i -g wrangler          # or use pnpm dlx wrangler
wrangler login             # one-time browser auth
```

## 1. Create the backend resources (once)

```bash
cd apps/server
wrangler d1 create cat-planet              # prints a database_id
wrangler r2 bucket create cat-planet-thumbs
wrangler secret put AUTH_SECRET            # paste a long random string
```

Copy the printed `database_id` into `apps/server/wrangler.jsonc`
(`d1_databases[0].database_id`) and replace the placeholder.

## 2. Apply migrations to the real database

```bash
pnpm --filter @cat-planet/server db:generate      # only when schema changed
wrangler d1 migrations apply DB --remote          # run from apps/server
```

## 3. Deploy the API

```bash
pnpm --filter @cat-planet/server deploy           # wrangler deploy
# → https://cat-planet-api.<your-subdomain>.workers.dev
```

Update CORS: put the web origin(s) into `wrangler.jsonc` → `vars.ALLOWED_ORIGINS`.

## 4. Build + deploy the web app

```bash
cd apps/web
echo "VITE_API_URL=https://cat-planet-api.<your-subdomain>.workers.dev" > .env.production
pnpm build
wrangler pages deploy dist --project-name cat-planet-web
# or upload dist/ to any static host (Vercel / Netlify / nginx)
```

## 5. Seed demo content (optional)

```bash
API_URL=https://cat-planet-api.<your-subdomain>.workers.dev \
  node apps/server/scripts/seed-demo.mjs
```

## Local development (no Cloudflare account needed)

```bash
pnpm install
pnpm --filter @cat-planet/server db:migrate:local   # local D1 (miniflare)
pnpm --filter @cat-planet/server dev                # API  on :8787
pnpm dev:web                                        # web  on :5173
node apps/server/scripts/seed-demo.mjs              # demo feed data
```

## Health checks

- API: `curl https://…workers.dev/health` → `{"ok":true,…}`
- Web: open `/explore` — planets from the API render with painted thumbnails
- Auth: DevTools → Application → Local Storage → `cat-planet-token`
