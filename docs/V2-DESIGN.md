# Cat Planet V2 设计方案

> 版本：v2.0 定稿 · 2026-11
> 前提：M1–M5 已完成（pnpm monorepo、Workers API、D1/R2、本地优先同步、社区流）
>
> **已拍板的决策**（2026-11）：
> 1. 登录方式 = 邮箱 + 密码（零第三方依赖）
> 2. 评论门槛 = **仅绑定邮箱的注册用户**可评（匿名不可评）
> 3. handle = 修改一次后锁定
> 4. 存量星球迁移后保持 `public`，新星球默认 `private`

## 0. V2 目标与原则

**目标**：从「匿名试用」升级为「有身份的社区」——可信的创作者、可关注的人、可对话的星球。

**不变的原则**（v2 不得破坏）：
1. 隐私默认私有——公开永远是显式动作
2. 匿名体验完整可用——不强制注册任何东西
3. 本地优先同步不降级——离线仍然能创建星球
4. 审核最小化——创作者自治为主，平台工具为辅

**明确不做**（范围守卫）：付费/打赏、私信聊天、AI 生成内容、排行榜。

---

## 1. 身份体系升级（Identity）

### 1.1 数据模型（D1 迁移 0001）

```sql
ALTER TABLE users ADD COLUMN email TEXT UNIQUE;          -- 可空：匿名用户为 NULL
ALTER TABLE users ADD COLUMN password_hash TEXT;          -- PBKDF2，仅邮箱登录时存在
ALTER TABLE users ADD COLUMN handle TEXT UNIQUE;          -- 公开主页地址，注册时生成
ALTER TABLE users ADD COLUMN bio TEXT;                    -- 个人简介 ≤200 字符
```

### 1.2 升级路径（关键设计：匿名账号 = 真实账号的种子）

```
匿名用户（已有 planets）                新访客
     │  Settings → 「升级账号」              │  也可以直接注册
     ▼                                      ▼
POST /me/link-email {email, password}   POST /session/register
     │ 绑定到【当前匿名 user.id】           │ 创建新 user
     ▼                                      ▼
星球/点赞/关注全部保留，无需迁移  ✅
```

- **绑定而非迁移**：升级 = 给当前匿名账号加上凭证。这是整个设计最重要的一条——用户不会丢失任何已创建的星球。
- 冲突处理：email 已绑定其他账号 → 返回 409 + 明确文案（v2.1 做「合并账号」：把旧账号 planets 复制过来）。

### 1.3 API

| 接口 | 说明 |
|---|---|
| `POST /session/register` | {email, password, displayName?} → 新账号 + JWT |
| `POST /session/login` | {email, password} → JWT（同 user 多设备登录，M4 同步自动拉取云端数据） |
| `POST /me/link-email` | 匿名账号绑定 email + 密码（需 Authorization） |
| `GET /u/:handle` | 公开主页（见 §3） |
| `PATCH /me/handle` | 修改 handle（v2.0 允许改一次，之后锁定） |

### 1.4 安全设计

- **密码哈希**：PBKDF2-SHA256 × 210,000 迭代（WebCrypto 原生，Workers 兼容；bcrypt/argon2 在 Workers 无原生实现，纯 JS 版本 CPU 超时风险大）
- **限流**：`/session/*` 与 `/me/link-email` 按 IP 10 次/分钟（D1 计数表 or CF WAF 免费规则）
- **密码找回**：v2.0 暂缺（依赖邮件服务）；v2.1 用 MailChannels（Workers 免费集成）补齐。v2.0 阶段文案明确「注册后请记住密码」

### 1.5 Web UX

- 导航头像菜单新增「升级账号」卡片（匿名时显示）→ Settings 页的账号区
- 登录页（新路由 `/login`）：邮箱+密码；注册/登录同一表单双 Tab
- 已登录显示邮箱徽章 + 退出登录按钮
- 登录后 `syncOnBoot()` 现有逻辑自动拉取云端星球——**多设备零额外开发**

---

## 2. 评论（Comments）

### 2.1 数据模型

```sql
CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  planet_id TEXT NOT NULL REFERENCES planets(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (length(body) <= 500),
  created_at INTEGER NOT NULL,
  deleted_at INTEGER                -- 软删除（保留占位「已删除」）
);
CREATE INDEX idx_comments_planet ON comments(planet_id, created_at DESC);
```

### 2.2 规则

| 规则 | 设计 |
|---|---|
| 谁能评论 | **仅绑定邮箱的注册用户**可评论（决策 #2）。匿名用户看到输入框位置显示升级引导：「注册后即可留言」→ 跳转 Settings/登录页 |
| 哪些星球可评 | **仅公开星球**；链接可见星球 v2.0 关闭评论（防链接爬虫滥用），v2.1 再议 |
| 身份展示 | 评论者显示 displayName + handle（可点击跳个人主页） |
| 内容 | 纯文本 ≤500 字，渲染时换行转义（永不 HTML） |
| 频率限制 | 每用户每星球 10 条/天 |
| 删除权 | 作者可删自己的；**星球主人可删任何到自己星球的评论**（创作者自治） |
| 通知 | v2.0 不做；v2.1 站内信 |

### 2.3 API

| 接口 | 说明 |
|---|---|
| `GET /planets/:id/comments?cursor=` | 游标分页，最新在前；含作者 displayName/handle |
| `POST /planets/:id/comments` | {body} → Comment（需登录，匿名身份也算登录态） |
| `DELETE /comments/:id` | 作者或星球主人；软删除 |

### 2.4 UX

- 星球页（沉浸模式）底部抽屉 + 详情弹窗内嵌评论列表
- 输入框单行起，自动增高至 5 行；发送按钮在 ≥1 字符时激活
- 匿名用户：输入框区域替换为升级引导卡（「注册后即可留言」+ 前往按钮），不显示输入框
- 删除按钮只对自己可删的评论显示（作者本人 or 星球主人，服务端判定）
- 空状态：「还没有留言。说点什么给 TA 吧。」
- 门槛说明文案：「评论仅对注册用户开放，以保护这个小社区。」

---

## 3. 关注与个人主页（Follows & Profiles）

### 3.1 数据模型

```sql
CREATE TABLE follows (
  follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower_id, followee_id)
);
CREATE INDEX idx_follows_followee ON follows(followee_id);
```

### 3.2 Handle 设计（关键）

- `users.handle`：唯一、URL 安全（`/u/:handle`）
- 注册/绑定邮箱时自动生成：displayName 的 slug 化 + 4 位随机后缀（如 `yuki-8f2a`）
- 修改规则：**仅一次**（防冒充循环改名），Settings 里改
- 匿名未注册用户没有 handle，不能被关注（合理：没有公开主页的人不该被关注）

### 3.3 个人主页 `/u/:handle`

**展示**：头像（猫预设头像）+ displayName + bio + 关注者/正在关注计数 + **公开星球网格**（复用探索页卡片组件）。

**隐私铁律**：主页只显示 `visibility = 'public'` 的星球；链接可见/私密的星球对任何人（包括关注者）都不可见。**星球需要新增 visibility 字段**：

```sql
ALTER TABLE planets ADD COLUMN visibility TEXT NOT NULL DEFAULT 'private';
-- 'private' | 'link' | 'public'
```

这同时把「分享链接」升级为正式的可见性模型（对齐原始产品的分享设计）。

### 3.4 API

| 接口 | 说明 |
|---|---|
| `GET /u/:handle` | 公开资料 + 公开星球列表（分页） |
| `POST /u/:handle/follow` `DELETE /u/:handle/follow` | 关注/取关（需登录，不能关注自己） |
| `GET /me/following` `GET /me/followers` | 列表（含 handle/displayName） |
| `GET /planets/feed?scope=following` | **探索页新增「关注」标签**：来自关注者的最新公开星球 |

### 3.5 UX

- 探索页卡片：创造者名字变为可点击 → 个人主页
- 卡片右上加 Follow 按钮（自己的卡片不显示）
- 探索页排序扩展为：最新 / 热门 / **关注**
- 个人主页星球卡片右上角显示该星球的可见性徽章（仅主人可见自己的私密标记）

---

## 4. 移动端深化 + PWA（v2.1–v2.2）

### 4.1 PWA（v2.1）

- `vite-plugin-pwa`：预缓存应用 shell（含懒加载 chunk），运行时策略：
  - API GET（feed/me）：Stale-While-Revalidate
  - 缩略图：Cache-First（immutable）
  - 离线回退：静态离线页「你在星际间暂时失联」
- 安装提示：仅首页展示一次，可永久关闭（remember-choice 存 localStorage）

### 4.2 触控与性能（v2.1）

- OrbitControls：touch damped 已有；补充双指捏合 zoom sensitivity 调优
- 移动端 DPR 自适应：`dpr={[1, window.devicePixelRatio > 2 ? 2 : devicePixelRatio]}` 已有，追加 **低帧率模式**（材质 shadow 关闭）当 `navigator.deviceMemory < 4`
- 记忆面板/评论抽屉改用 bottom-sheet 交互（移动端 <720px）

### 4.3 推送（v2.2，暂缓）

Web Push（iOS PWA 支持已可用但复杂）——仅用于「你的星球收到新留言」单一场景，可关闭。v2 不做。

---

## 5. CI/CD（v2.0 同步交付）

GitHub Actions `.github/workflows/ci.yml`：

```
PR:  install → typecheck(全部包) → vitest → build
main: 上述全部 → wrangler deploy (API) + pages deploy (web)
     secrets: CLOUDFLARE_API_TOKEN, VITE_API_URL
```

补充 lint 基线（eslint + typescript-eslint recommended，规则从宽起步）。

---

## 6. 迁移与兼容性核查

| 变更 | 对现有用户的影响 | 处理 |
|---|---|---|
| planets.visibility 默认 'private' | **现有星球全部变私有** —— 但探索流会突然清空！ | 迁移 SQL：`UPDATE planets SET visibility='public' WHERE …`？**不**——正确做法：迁移时对**已有数据**默认 `'public'`（它们本来就是公开探索的），新星球默认 `'private'`。通过迁移脚本分两步处理 |
| users.handle 新列 | 老用户无 handle → 探索页创作者不可点击 | 迁移时为全部现有用户生成 handle |
| 评论表 | 纯新增 | 无影响 |

---

## 7. 里程碑切分

| 里程碑 | 内容 | 预估 |
|---|---|---|
| **M6** | 迁移（handle/visibility/comments/follows 表）+ 身份升级 API（register/login/link-email）+ 登录页 + Settings 账号区 | 大 |
| **M7** | 评论（API + UI + 频率限制）+ visibility 模型落地（含分享链接改造） | 中 |
| **M8** | 关注 + 个人主页 + 「关注」信息流 | 中 |
| **M9** | PWA + 移动端深化 | 小 |
| **M10** | CI/CD（可与 M6 并行，先立 PR 检查） | 小 |

---

## 8. 开放决策点（需要产品拍板）

1. **登录方式**：邮箱+密码（零第三方依赖，推荐）vs 只做 OAuth（Google/GitHub，需注册应用）vs 两者
2. **评论门槛**：匿名身份可评（推荐，符合 v1 精神）vs 仅绑定邮箱的用户可评（社区质量更高但流失即时互动）
3. **handle 可改性**：改一次后锁定（推荐）vs 随时可改（冒充风险）
4. **存量星球可见性**：迁移时全部保持 public（推荐，探索流不清空）vs 全部转 private（尊重悲观假设但社区清空）
