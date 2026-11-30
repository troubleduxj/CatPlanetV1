# Cat Planet · 喵星

> **它们没有离开，只是回到了喵星。**  
> 为去往喵星的小天使与陪伴在身旁的毛孩子，建一座永不熄灯的 3D 微缩星球与温暖社区。

Cat Planet 是一个基于 **React Three Fiber + Cloudflare 全家桶（Workers / D1 / R2 / Pages）** 的全栈 Monorepo Web/PWA 应用。星球仅以约 `1 KB` 的确定性配方保存，客户端程序化实时渲染 3D 黏土星球、四季庭院与 16 维定制小猫，在 Cloudflare 免费额度内即可长期运行。

---

## 核心特性

### 3D 喵星海与双尺度沉浸体验
- **可交互 3D 喵星海（首页 & 探索页复用）**：3 级 LOD 分层渲染（LOD 0 全细节焦点主星 + LOD 1 黏土微缩猫星 + LOD 2 单 Draw Call 星海），支持悬停名牌、点击飞跃切换焦点、星海全景 / 聚焦星体双机位以及「送出星光」金色粒子爆发。
- **公平的星海排布**：祝福数映射星光亮度与近景引力；同时保证**登录用户自己的喵星**与**7 天内新点亮的喵星**优先在近景露面，拒绝冷冰冰的排行榜。
- **轨道全景 ⇄ 着陆庭院**：丝滑穿云着陆到 3D 庭院，支持多机位运镜、自由漫步/定点陪伴模式与点击轻抚互动。
- **16 维猫咪外观精调**：自定义圆润度、耳型（尖/圆/折耳）、尾型、毛色花纹、毛长、面纹、小白袜、左右独立异瞳、头饰（含天使光环）与颈饰铭牌。
- **治愈陪伴与留存导出**：
  - 零外部音频文件的 WebAudio 主题白噪音与 24Hz 呼噜声 + 禅意模式（`H` 键隐藏 HUD）。
  - 高清纪念明信片生成（横/竖版、深空/象牙纸、真实猫照徽章）。
  - 一键导出标准 `.glb` 3D 模型（可用于 Blender / 3D 打印）与 `.planet.json` / `.cat.json` 离线配方归档。
- **自适应画质与首屏优化**：按设备内存、移动触控与软件 WebGL 自动分档降级；自托管 `Fraunces Variable` / `Inter Variable` 字体，移除 Google Fonts 阻塞依赖，配合 PWA 离线缓存。

### 账号安全、只读游客模式与管理后台
- **游客只读防刷机制**：未登录访客可自由漫游 3D 喵星海、着陆参观公开庭院、查看留言与分享链接，不自动创建匿名账号；**创建猫咪/星球、送出星光、留言、关注**均要求注册登录并受 D1 持久化限流保护。
- **身份与可见性**：邮箱 + 密码（PBKDF2-SHA256）、重置密码、全端吊销（`token_version`）、个人主页 `/u/:handle`（限改一次），以及星球三级可见性（`private` / `link` / `public`，新星球默认私密）。
- **用户管理后台（`/#/admin`）**：支持 `ADMIN_EMAILS` 超管白名单与数据库 `role` 双重授权，提供用户概览统计、搜索筛选、分页、修改昵称、停用/恢复账号（立即吊销全端会话并禁止登录）、强制下线、升降管理员与级联删除（含 R2 缩略图清理）。

---

## 仓库结构

```text
cat-planet/
├── apps/
│   ├── web/              # 前端：Vite + React 19 + React Three Fiber + Zustand + TanStack Query + PWA
│   └── server/           # 后端：Cloudflare Workers + Hono + Drizzle ORM + D1 (SQLite) + R2
├── packages/
│   └── shared/           # 前后端共享 Zod 契约（星球配方、猫咪形态、社区与管理端 DTO）
├── docs/
│   ├── CLOUDFLARE-SETUP-CN.md        # Cloudflare 零基础部署与运维指南
│   ├── V2-DESIGN.md                  # V2 社区与身份体系设计文档
│   └── PROJECT-ANALYSIS-AND-ROADMAP.md
├── DEPLOY.md             # 英文部署速查
└── .github/workflows/ci.yml          # PR 检查（Lint / Typecheck / Test / Build）与主分支自动部署
```

---

## 本地开发

> 环境要求：Node.js `>= 20`、`pnpm@10.10.0`

```bash
# 1. 安装依赖
pnpm install

# 2. 初始化本地 D1 数据库（应用全部 0000–0006 迁移）
pnpm --filter @cat-planet/server db:migrate:local

# 3. 启动本地后端 API（默认 http://localhost:8787）
#    如需本地测试 /#/admin，可附带 --var ADMIN_EMAILS:你的邮箱
cd apps/server
npx wrangler dev --port 8787 --var ADMIN_EMAILS:admin@catplanet.local

# 4. 新开终端启动前端开发服务器（http://localhost:5173）
pnpm dev:web

# 5. （可选）向本地 API 灌入演示星球数据
pnpm seed:demo
```

---

## 常用脚本

| 命令 | 说明 |
|---|---|
| `pnpm dev:web` | 启动前端 Vite 开发服务器（`:5173`） |
| `pnpm build:web` | 类型检查并构建前端生产包与 PWA |
| `pnpm lint` | 全仓 ESLint 检查 |
| `pnpm typecheck` | 全工作区 TypeScript 校验（`shared` / `server` / `web`） |
| `pnpm test` | 运行前后端全部 Vitest 单元测试 |
| `pnpm --filter @cat-planet/server db:migrate:local` | 应用本地 D1 迁移 |
| `pnpm --filter @cat-planet/server deploy` | 部署 Cloudflare Workers API |
| `pnpm --filter @cat-planet/web deploy` | 部署 Cloudflare Pages 前端 |

---

## 生产环境变量与密钥

### 后端（`apps/server/wrangler.jsonc` & `wrangler secret`）

| 变量 / Secret | 必填 | 说明 |
|---|---|---|
| `AUTH_SECRET` | 是（Secret） | JWT HS256 签名密钥 |
| `ADMIN_EMAILS` | 推荐（Secret） | 超级管理员邮箱白名单（逗号分隔，可访问 `/#/admin`） |
| `ALLOWED_ORIGINS` | 是（Var） | 允许跨域的前端来源列表（逗号分隔） |
| `WEB_ORIGIN` | 是（Var） | 前端正式域名（用于密码重置邮件链接） |
| `AUTH_PBKDF2_ITERATIONS` | 否（Var） | PBKDF2 迭代次数（免费版 Workers 建议 `30000`） |
| `AUTH_TOKEN_TTL_DAYS` | 否（Var） | JWT 有效期天数（默认 `30`） |
| `RESEND_API_KEY` / `MAIL_FROM` | 否（Secret） | 可选 Resend 邮件配置（用于找回密码发信） |

### 前端（`apps/web/.env.production` 或 GitHub Actions Variables）

| 变量 | 说明 |
|---|---|
| `VITE_API_URL` | 后端 API 根地址（例如 `https://api.your-domain.com`） |

> 完整部署步骤、远程 D1 迁移与自有域名绑定请参见 [docs/CLOUDFLARE-SETUP-CN.md](./docs/CLOUDFLARE-SETUP-CN.md) 或 [DEPLOY.md](./DEPLOY.md)。

---

## 里程碑进展

- [x] **M1–M5 基础闭环**：Monorepo + 确定性 3D 星球引擎 + Hono/D1/R2 API + 本地优先同步 + 代码分割与测试基线
- [x] **M6–M10 社区与工程化**：邮箱身份体系、可见性与评论自治、关注与个人主页、PWA、GitHub Actions CI/CD
- [x] **视觉与互动升级**：四足手办级 3D 猫咪、16 维外观精调、黏土/果冻海着色器、双尺度着陆庭院、WebAudio 音景、明信片与 `.glb` / JSON 导出
- [x] **星海与安全治理**：3 级 LOD 交互式 3D 喵星海（首页 & 探索页）、未登录只读防刷模式、`/admin` 用户管理后台与字体自托管
