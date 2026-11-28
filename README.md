# Cat Planet — Monorepo

为每只猫建造一颗小星球。从原型演进而来的可维护全栈系统。

## 结构

```
apps/web      前端（Vite + React 19 + React Three Fiber）
apps/server   API（Cloudflare Workers + Hono + D1，M2 起步）
packages/shared  前后端共享契约（Zod schema：星球配置 / 猫档案 / API DTO）
```

## 开发

```bash
pnpm install
pnpm dev:web        # http://localhost:5173
pnpm test           # Vitest 全部测试
pnpm build:web      # 前端构建
pnpm typecheck      # 全工作区类型检查
```

## 路线图

V2 进行中（docs/V2-DESIGN.md）：M6 身份体系 ✅ · M7 评论+可见性 ✅ · M8 关注+主页 ✅ · M9 PWA ✅ · M10 CI/CD ✅

- [x] M1 工作区搭建 + 前端迁入 + shared 契约包
- [x] M2 API 骨架（Hono + D1 + 匿名 token）
- [x] M3 核心接口（保存星球 / 探索流 / 点赞 / R2 缩略图）
- [x] M4 前端接入 API（本地优先同步 + TanStack Query 探索流）
- [ ] M5 工程化（代码分割 / 错误边界 / 测试 / wrangler 部署）
