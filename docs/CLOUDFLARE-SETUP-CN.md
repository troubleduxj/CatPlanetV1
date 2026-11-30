# Cloudflare 配置详细指南（Cat Planet）

> 目标读者：第一次使用 Cloudflare。全程约 20 分钟，免费额度内完成。
> 项目：`apps/server`（Workers API + D1 数据库 + R2 缩略图存储）+ `apps/web`（静态前端，Pages 托管）。

---

## 第 0 步：准备（一次性）

### 0.1 注册 Cloudflare 账号
1. 打开 https://dash.cloudflare.com/sign-up
2. 输入邮箱 + 设置密码 → 邮箱验证
3. 登录后选择 Free（免费）套餐，**不需要添加网站/域名**（我们只用 Workers/Pages/D1/R2，不托管域名也能用）

### 0.2 登录 wrangler（命令行工具）
```bash
cd D:\Projects\cat-planet\apps\server
pnpm dlx wrangler login
```
会自动打开浏览器 → 点击 **Allow** 授权 → 终端显示成功。

> ⚠️ 如果浏览器打不开（国内网络），终端会显示一个 URL——手动复制到浏览器打开即可。

---

## 第 1 步：创建 D1 数据库（星球的家）

```bash
wrangler d1 create cat-planet
```

输出类似：
```
✅ Successfully created DB "cat-planet"
database_id = "abcd1234-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
```

**复制这个 `database_id`**，打开 `apps/server/wrangler.jsonc`，替换占位符：

```jsonc
"d1_databases": [
  {
    "binding": "DB",
    "database_name": "cat-planet",
    "database_id": "abcd1234-xxxx-...",   ← 粘贴到这里
    "migrations_dir": "drizzle"
  }
]
```

---

## 第 2 步：启用 R2 并创建存储桶（缩略图的家）

> ⚠️ **唯一需要绑卡的步骤**：R2 即使只用免费额度，也需要在 Dashboard 绑定一张信用卡/PayPal（不使用不扣费）。不想绑卡可以跳过本步——星球一切正常，只是缩略图上传功能暂不可用。

1. Dashboard → 左侧 **R2 Object Storage** → 点击 **Purchase R2**（按提示绑卡，$0/月）
2. 回到终端：
```bash
wrangler r2 bucket create cat-planet-thumbs
```

---

## 第 3 步：设置生产环境密钥

```bash
# 先生成一个随机密钥（复制输出）
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 设置为生产密钥（会提示粘贴）
wrangler secret put AUTH_SECRET

# 配置超级管理员邮箱白名单（逗号分隔，可访问 /#/admin 用户管理后台）
wrangler secret put ADMIN_EMAILS
# 例如输入：your-email@example.com
```

---

## 第 4 步：部署 API

```bash
wrangler deploy
```

输出：
```
Deployed cat-planet-api triggers (…)
https://cat-planet-api.你的子域.workers.dev
```

**记下这个 URL**（后面前端要用）。

验证：
```bash
curl https://cat-planet-api.你的子域.workers.dev/health
# → {"ok":true,...}
```

---

## 第 5 步：远程数据库迁移（建表）

```bash
wrangler d1 migrations apply DB --remote
```
提示确认 → 输入 `yes`。3 个迁移文件会依次应用（users/cats/planets/likes/comments/follows 全部建表 + 存量回填）。

---

## 第 6 步：配置 CORS（前端域名白名单）

先部署前端拿到域名（第 8 步），**然后**回来改一次：

打开 `apps/server/wrangler.jsonc`，把前端域名加进白名单：

```jsonc
"vars": {
  "ALLOWED_ORIGINS": "http://localhost:5173,https://cat-planet-web.pages.dev"
}
```

重新部署：
```bash
wrangler deploy
```

---

## 第 7 步：构建并部署前端（Pages）

```bash
cd D:\Projects\cat-planet\apps\web

# 写入生产 API 地址
echo "VITE_API_URL=https://cat-planet-api.你的子域.workers.dev" > .env.production

# 构建 + 部署
pnpm build
pnpm wrangler pages deploy dist --project-name cat-planet-web
```

首次部署会询问是否创建项目 → 回车确认。完成后得到：

```
https://cat-planet-web.pages.dev
```

---

## 第 8 步：灌入演示数据（可选）

```bash
cd D:\Projects\cat-planet\apps\server
API_URL=https://cat-planet-api.你的子域.workers.dev node scripts/seed-demo.mjs
```

---

## 第 9 步：最终验证清单

| 检查 | 方法 | 期望 |
|---|---|---|
| API 健康 | 浏览器打开 `API地址/health` | `{"ok":true,...}` |
| 前端打开 | 浏览器打开 Pages 域名 | 首页 + 3D 星球 |
| 注册 | 设置页绑定邮箱 | 显示邮箱徽章 |
| 建星球 | 创建向导走完 → 保存 | 无报错，收藏可见 |
| 探索流 | 公开星球出现在探索页 | 卡片有缩略图 |
| 评论 | 注册账号在公开星球留言 | 留言即时显示 |

---

## 第 10 步：GitHub 自动部署（可选，推荐）

让每次 `git push` 到 main 自动部署（CI 配置已写好 `.github/workflows/ci.yml`）：

### 10.1 创建 API Token
Dashboard → 右上角头像 → **My Profile** → **API Tokens** → **Create Token** → 选 **Custom token**：

| 权限 | 级别 |
|---|---|
| Account · Workers Scripts | Edit |
| Account · D1 | Edit |
| Account · Workers R2 Storage | Edit |
| Account · Cloudflare Pages | Edit |

Zone Resources: Include All zones → Continue → 创建并**复制 Token**（只显示一次）。

### 10.2 配置 GitHub
GitHub 仓库 → **Settings** → **Secrets and variables** → **Actions**：

- **Secrets** → New repository secret：
  - Name: `CLOUDFLARE_API_TOKEN`，Value: 上一步的 Token
- **Variables** → New repository variable：
  - Name: `VITE_API_URL`，Value: API 地址

### 10.3 触发
```bash
git push
```
GitHub 仓库的 **Actions** 标签页可以看到：类型检查 → 测试 → 构建 → 自动部署 API 和前端。

---

## 常见问题排查

| 症状 | 原因 | 解决 |
|---|---|---|
| 前端报 CORS 错误（Network 面板红色 blocked） | 前端域名不在白名单 | 第 6 步：ALLOWED_ORIGINS 加上前端域名再部署 |
| `wrangler deploy` 提示 database_id 无效 | 第 1 步的 ID 没替换或复制错 | 重新复制 database_id |
| 缩略图上传 500 | R2 未启用/桶名不匹配 | 检查第 2 步，桶名必须是 `cat-planet-thumbs` |
| 登录后星球不出现 | 同步失败 | 打开 DevTools Console 看 `[sync]` 警告；确认 API 地址正确 |
| workers.dev 域名打不开 | 国内网络对该域名不稳定 | 方案 A：用代理/换网络验证；方案 B：绑定自有域名（Dashboard → Workers → Custom Domains，需域名托管在 Cloudflare） |
| 页面能开但数据全空 | API 未部署或 VITE_API_URL 错 | 检查 `.env.production` 与 `/health` |

---

## 费用说明（免费额度内 = ¥0/月）

| 资源 | 免费额度 | 本项目用量 |
|---|---|---|
| Workers 请求 | 10 万次/天 | 社区规模足够 |
| D1 存储 | 5 GB | 一颗星球 ≈ 1KB → 数百万颗 |
| R2 存储 | 10 GB（需绑卡激活） | ≈ 37 万张缩略图 |
| Pages | 无限请求，500 次/月部署 | 足够 |

超出后 Workers 付费版 $5/月起。完全免费额度内可以长期运行一个小型社区。

---

## 第 11 步：线上安全与运维基线清单

正式对外公测前，建议按以下清单完成生产安全配置：

1. **执行安全迁移 `0004_security_ops.sql`**（含 D1 持久化限流表 `rate_limits`、会话版本号 `token_version` 与密码重置表 `password_resets`）：
   ```bash
   cd D:\Projects\cat-planet\apps\server
   npx wrangler d1 migrations apply DB --remote
   ```
2. **锁定生产 CORS 与前端来源**：
   在 `apps/server/wrangler.jsonc` 的 `vars` 中将 `ALLOWED_ORIGINS` 与 `WEB_ORIGIN` 更新为正式域名（移除 `localhost` 或仅保留开发环境覆盖）。
3. **配置密码重置邮件服务（Resend，免费 3,000 封/月）**：
   ```bash
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put MAIL_FROM   # 例如: Cat Planet <no-reply@你的域名>
   ```
4. **升级密码哈希强度（Workers Paid $5/月 时推荐）**：
   将 `wrangler.jsonc` 中的 `AUTH_PBKDF2_ITERATIONS` 从 `30000` 提升至 `210000` 或 `600000`；`AUTH_TOKEN_TTL_DAYS` 保持 `30`（默认 30 天，用户可通过 `POST /me/logout-all` 或改密即时吊销旧会话）。
5. **Cloudflare WAF 边缘限流（纵深防御）**：
   在 Cloudflare Dashboard → **Security → WAF → Rate limiting rules** 为 `/session/*` 与 `/me/link-email` 添加边缘限流规则（如每 IP 每分钟 15 次），与 D1 应用层限流形成双层保护。
