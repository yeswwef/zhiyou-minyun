<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md — 智游闽韵开发与维护指南

> 本文件面向接手本仓库的开发者/代理。**代码是唯一事实来源**；README、docs 与历史文档可能落后于实现，遇到冲突以 `app/`、`features/`、`lib/`、`prisma/` 的实际代码为准。
>
> 当前快照（2026-12-21）：45 个 `page.tsx`、74 个 `app/api/**/route.ts`（102 个 HTTP 方法）、28 个 Prisma 模型、10 个 `features/*` 业务模块。
> 2026-12-19 已合并队友的商品评价、退款、商户入驻审核、内容审核与平台审计日志；2026-12-21 再合并场馆/票务项目/时段编辑、应急处置记录、退款驳回原因、商户导出与重新提交入驻等升级；本地 A 方案 UI、登录视频背景与认证修复保留。
> 任何业务代码变更后，必须在根目录 `项目修改记录.log` 追加记录，并同步更新本文件中受影响的结构/接口说明。

---

## 1. 项目定位

「智游闽韵」是面向福州文旅场景的一站式 AI 服务平台，覆盖四个端：

| 端 | 角色 | 入口 | 主要能力 |
|---|---|---|---|
| 游客端 | `C` | `/home`、`/resources`、`/ask`、`/plan`、`/recognition`、`/tickets`、`/shop`、`/learn`、`/community`、`/help`、`/profile` | 资源检索、AI 问答、图片识景、行程规划/分享、票务预约、商城、非遗课程、社区、便民应急、商品评价/退款申请 |
| 商户端 | `B` | `/b/dashboard` 等 | 经营看板、商品/订单/核销、退款处理、入驻资料、非遗工作室、体验课与报名 |
| 平台治理端 | `ADMIN` | `/admin/dashboard` 等 | 用户/内容/商品订单治理、商户入驻审核、评价/退款审核、平台审计、AI 运营观察、票务总览 |
| 景点服务端 | `TICKET_ADMIN` | `/admin/tickets` 等 | 场馆、票务项目、场次库存、预约核销、应急工单 |

演示账号（仅演示，上线前必须改密）：统一密码 `demo123456`；游客 `demo_buyer_chen`、`demo_buyer_lin`、`demo_buyer_su`，商户 `demo_merchant`，平台管理员 `demo_admin`，景点管理员 `demo_ticket`。社区演示另有 `demo_lin`、`demo_arong`。

---

## 2. 技术栈与版本

| 层 | 选型 |
|---|---|
| 框架 | Next.js 16.3.6（App Router，Turbopack 构建）、React 19.2.8、TypeScript 5（strict） |
| 样式 | Tailwind CSS 4、CSS Modules、全局样式 `app/globals.css` |
| 数据库 | MySQL 8、Prisma 7（`@prisma/client` + `@prisma/adapter-mariadb`） |
| 缓存/并发 | Redis/ioredis（可选；票务缓存、分布式锁、限流）；无 Redis 时进程内降级 |
| 向量检索 | 本地 `.data/rag/index.json` 为主；Qdrant 可选（`QDRANT_URL`/`VECTOR_BACKEND`） |
| 大模型 | 千问 OpenAI 兼容接口：对话/视觉/Embedding；可选重排；RAG 联网检索 |
| 地图 | 高德 Web 服务 API（POI/天气/路线/静态图）+ Web 端 JS API（`/help` 地图） |
| 鉴权 | HMAC-SHA256 签名 Cookie（`zhiyou_session_v2`，7 天）+ scrypt 密码哈希 + 角色字段 |
| 图表/UI | Recharts、lucide-react、framer-motion、sonner |

---

## 3. 目录结构

```text
app/
  layout.tsx                 根布局（lang=zh-CN）
  page.tsx                   / -> redirect("/home")
  (c)/                       游客端页面（无统一强制登录）
    home/ resources/ ask/ plan/ recognition/ help/
    tickets/ shop/ learn/ community/ profile/ login/ feature/
  b/                         商户端（服务端鉴权 + MerchantShell + 5 个页面 + /b 重定向）
  admin/
    (governance)/            ADMIN：dashboard/users/content/commerce/ai
    (service)/               TICKET_ADMIN：tickets/bookings/emergency
  api/                       74 个 route.ts，见第 8 节
features/                    领域组件与前端逻辑（10 个模块）
  ai-chat/                   问答展示、SSE 客户端、引用卡片
  community/                 帖子/评论/点赞/收藏/关注/表单校验
  destination-resources/     资源卡、收藏、加入行程
  help/                      高德定位、设施、天气、应急
  itinerary/                 模板/AI 行程、路线图、分享
  merchant/                  商户 DTO、价格/状态文案
  rag/                       RAG 内核（检索、模型、审计、SSE、索引）
  recognition/               识景校验与模型调用
  tickets/                   票务 DTO、缓存、限流、并发准入
  commerce/                  商城/非遗共享 CSS（无 TS 导出）
lib/                         db/auth/roles/redis/client-id/utils
prisma/                      schema.prisma、migrations、seed.ts、seed-tickets.ts、资源/商城数据
scripts/                     RAG 摄取、评测、联网 smoke、报告脚本
tests/                       RAG 单测/联网测试
public/                      图片、上传目录（上传内容不入库）
docs/                        数据库、RAG、源码导航文档
deploy/                      宝塔部署模板与说明
```

### 3.1 页面职责（45 个）

**游客端（C）**

| 路由 | 作用 |
|---|---|
| `/` | 重定向 `/home` |
| `/home` | 首页：服务入口、推荐资源、精选内容 |
| `/resources`、`/resources/[id]` | 资源筛选/搜索、资源详情（按 slug）、收藏/加入行程 |
| `/ask` | AI 文化问答（SSE、引用、历史） |
| `/plan` | 行程规划：模板、AI 定制、地图、保存/分享 |
| `/recognition` | 上传图片识景与知识讲解 |
| `/help` | 便民设施地图、天气、应急求助 |
| `/tickets`、`/tickets/[id]` | 票务目录、场次选择与预约 |
| `/shop`、`/shop/[id]` | 商城分区/搜索/排序、商品详情与下单 |
| `/learn` | 非遗作品展厅、体验课报名/取消 |
| `/community`、`/community/[id]` | 社区列表/详情、点赞收藏评论 |
| `/community/new`、`/community/[id]/edit` | 新建/编辑帖子（未登录跳登录） |
| `/community/users/[id]`、`/community/mine` | 创作者主页；旧入口重定向到 `/profile/posts` |
| `/profile` 及子页 | 概览、票务、订单、行程、收藏、足迹、问答历史、帖子、粉丝/关注 |
| `/login` | 四端登录/注册，`endpoint` 选端、`next` 回跳 |
| `/feature/[slug]` | 静态功能说明占位页 |

**商户端（B）**：`/b`（重定向工作台）、`/b/dashboard`、`/b/products`、`/b/orders`、`/b/studio`、`/b/settings`；`app/b/layout.tsx` 做服务端身份校验，页面使用 `components/merchant/MerchantShell.tsx`。

**平台治理（ADMIN）**：`/admin/dashboard`、`/admin/users`、`/admin/content`、`/admin/commerce`、`/admin/ai`。

**景点服务（TICKET_ADMIN）**：`/admin/tickets`、`/admin/bookings`、`/admin/emergency`。

> 页面组件大多保持“薄入口”：服务端 `page.tsx` 负责取数/重定向，复杂交互在 `features/*` 的 client 组件中。全仓只有 `app/(c)/community/layout.tsx` 显式 `dynamic = "force-dynamic"`。

---

## 4. 运行方式

### 4.1 前置

- Node.js **≥ 20.9**（本地/服务器已验证 Node 24.22.3；Next 16 不支持过旧 Node）。
- MySQL 8（必需）；Redis 7（可选，但票务并发/限流建议启用）；Qdrant（可选，本地索引可替代）。
- 项目根执行；`fuzhou_rag/` 默认与项目同级（可用 `RAG_SOURCE_DIR` 覆盖）。

### 4.2 首次启动

```bash
npm ci
cp .env.example .env        # 然后按第 5 节填值
npx prisma generate
npx prisma migrate deploy   # 空库；若导入完整 SQL 则不要执行
npx prisma db seed          # 默认只写 24 条资源
SEED_DEMO_COMMUNITY=true SEED_DEMO_MERCHANT=true npx prisma db seed  # 完整社区/商户演示数据
npm run db:seed:tickets     # 场馆/票务/预约 + demo_admin/demo_ticket
npm run dev                 # http://localhost:3000
```

RAG 本地索引默认不存在，需要：

```bash
# 确保 ../fuzhou_rag 存在
npm run rag:ingest -- --vectors   # 生成 .data/rag/index.json
npm run rag:test
```

### 4.3 常用脚本

| 命令 | 用途 |
|---|---|
| `npm run dev` / `build` / `start` | 开发 / 生产构建 / 启动 |
| `npm run typecheck` | `tsc --noEmit`，提交前必跑 |
| `npm run lint` | ESLint |
| `npm run db:generate` | Prisma Client |
| `npm run db:migrate` / `db:deploy` | 开发迁移 / 生产迁移 |
| `npm run db:push` / `db:studio` | 原型同步 / Prisma Studio |
| `npm run db:seed:tickets` | 只补票务演示数据（`prisma/seed-tickets.ts`） |
| `npm run rag:ingest -- --vectors` | 重建本地 RAG 索引 |
| `npm run rag:test` | RAG 单测/联网单测 |
| `npm run rag:web:smoke` | 联网检索冒烟 |
| `npm run rag:eval` / `rag:eval:live` | RAG 离线/联网评测 |

### 4.4 生产/宝塔

- 宝塔部署详细步骤见 `deploy/README-宝塔部署.md`；模板：`deploy/env.production.example`、`deploy/ecosystem.config.cjs`、`deploy/nginx-zhiyou.conf.example`。
- 生产建议 HTTPS：登录/注册按请求的 `X-Forwarded-Proto`（缺失时用请求协议）决定 Cookie 的 `Secure`；正式域名仍应启用 HTTPS。
- 反向代理需 `proxy_buffering off`、`proxy_read_timeout 300s`、`client_max_body_size 12m`（AI SSE/识景/上传）。
- 完整 SQL 导入的库不要再跑 `prisma migrate deploy`；迁移历史与 SQL 二选一。

---

## 5. 环境变量

以 `.env.example` 为模板；`.env`/`.env.local` 不入库，真实 Key 不得写进代码、日志、文档或截图。

| 分组 | 变量 | 说明 |
|---|---|---|
| 基础 | `NODE_ENV`、`PORT` | 生产为 `production`；Next 默认 3000 |
| 数据库 | `DATABASE_URL` | MySQL 连接串；Prisma adapter 直接解析 |
| Redis | `REDIS_URL` | 可选；缺省则缓存/限流降级进程内 |
| 会话 | `AUTH_SECRET` | 生产必填，≥32 字节随机值；缺失会抛错 |
| 模型 | `DASHSCOPE_API_KEY`、`DASHSCOPE_BASE_URL` | 千问/兼容接口 |
| 模型 | `LLM_MODEL`、`VL_MODEL`、`EMBEDDING_MODEL`、`EMBEDDING_DIM` | 对话/视觉/向量 |
| 模型 | `RAG_FAST_MODEL`、`RAG_AUDIT_MODEL`、`RAG_FOLLOWUP_MODEL` | 快速/审计/追问；留空回落 LLM |
| RAG | `RAG_SOURCE_DIR`、`RAG_DATA_DIR` | 原始知识与索引目录 |
| RAG | `RAG_API_KEY`、`RAG_MODEL_BASE_URL`、`RAG_RERANK_URL`、`RAG_RERANK_MODEL` | 可选独立 Key/重排 |
| RAG | `RAG_LOG_LEVEL`、`RAG_WEB_ENABLED`、`RAG_WEB_MODEL`、`RAG_WEB_TIMEOUT_MS` | 日志、联网检索 |
| 向量 | `QDRANT_URL`、`QDRANT_COLLECTION`、`VECTOR_BACKEND` | `auto` 优先 Qdrant，失败回退本地 |
| 地图 | `AMAP_WEB_KEY` | 服务端 POI/天气/路线/静态图 |
| 地图 | `NEXT_PUBLIC_AMAP_JS_KEY`、`NEXT_PUBLIC_AMAP_SECURITY_CODE` | 浏览器地图；**构建时注入**，改后必须重新 build |

`NEXT_PUBLIC_*` 不是运行时变量，部署后改 `.env` 不会改变已构建前端。

---

## 6. 数据模型（28 个 Prisma 模型）

| 域 | 模型 | 要点 |
|---|---|---|
| 身份 | `User`、`UserFollow` | `User.role`：C/B/ADMIN/TICKET_ADMIN；商户资料在 User 上；`merchantStatus`：PENDING/APPROVED/REJECTED；`disabledAt` 软禁用；关注复合唯一 |
| 资源/行程 | `Resource`、`Tag`、`ResourceTag`、`Favorite`、`ResourceView`、`Trip`、`SharedPlan` | Resource 以 `slug` 对外；类型 SCENIC/FOOD/ICH；`visible` 控制公开；`Favorite`、`ResourceView` 复合唯一；`Trip.items` 为 JSON；`SharedPlan.plan` 为 JSON 快照、无外键 |
| 社区 | `CommunityPost`、`CommunityPostImage`、`CommunityPostLike`、`CommunityPostFavorite`、`CommunityComment` | 帖子类型 CHECKIN/REVIEW；状态 PUBLISHED/HIDDEN；点赞/收藏复合唯一 |
| AI | `ChatSession`、`ChatMessage` | `ChatSession.userId` 可空（匿名会话不落库；登录会话归属校验）；消息含引用 JSON |
| 交易 | `Product`、`Order`、`Review`、`StudioWork`、`ExperienceClass`、`ClassEnrollment` | 金额一律整数**分**；商品五类 HOMESTAY/DINING/HANDICRAFT/SOUVENIR/STUDYTOUR；Order 状态 PENDING/PAID/VERIFIED/CANCELLED，`refundStatus`：NONE/REQUESTED/APPROVED/REJECTED，`refundRejectReason` 保存商户驳回原因；`orderNo`、`verifyCode` 唯一；Review 一单一评、`hidden` 隐藏审核 |
| 平台治理 | `AuditLog` | `actorId/actorName/action/entity/entityId/detail`，记录管理员审核与退款操作 |
| 票务/应急 | `Venue`、`TicketItem`、`TicketSlot`、`TicketBooking`、`EmergencyRequest` | 场馆 SCENIC/MUSEUM/PERFORMANCE；场次容量/已约人数；预约含核销码；`EmergencyRequest.handleNote`/`handledByName`/`handledAt` 记录处置说明；`EmergencyRequest.userId` 只做逻辑关联（无外键） |

> `order` 是 MySQL 保留字，原生 SQL 必须反引号。`prisma/schema.prisma` 是模型权威；迁移在 `prisma/migrations/`。

---

## 7. 核心模块与数据流

### 7.1 鉴权与角色

- 登录：`app/api/auth/login/route.ts`；`endpoint` 映射 `admin→ADMIN`、`ticket→TICKET_ADMIN`、`merchant→B`、`guest→C`；身份不匹配 403；写 `zhiyou_session_v2`（httpOnly/sameSite=lax/生产 secure，7 天），同时清理旧 `zhiyou_session` 的 `/` 与 `/admin` 路径。
- 注册：`auth/register` 仅允许 B/C；商户必须 `merchantName`，新注册商户初始 `merchantStatus=PENDING`。
- 读取：`getSessionUser()`（`lib/auth.ts`）返回用户/商户资料并检查 `disabledAt`；API 常用 `getSessionUserId()`。
- 守卫：`lib/roles.ts` 的 `guardVisitor()`（仅 C）、`guardAdmin()`（仅 ADMIN）、`guardTicketAdmin()`（仅 TICKET_ADMIN）、`guardAdminOrTicket()`（ADMIN/TICKET_ADMIN）、`guardMerchant()`（B 且审核通过）。
- 页面拦截：`app/admin/layout.tsx` 总闸；`(governance)` 仅 ADMIN，`(service)` 仅 TICKET_ADMIN；B 端 layout 做服务端登录与角色校验，页面套 `components/merchant/MerchantShell.tsx`；API 仍各自校验。
- 当前没有 `middleware.ts`，不要假设有全局拦截；每个需要保护的路由/页面自行判断。

### 7.2 资源 → 收藏 → 行程

- `/resources` 调 `GET /api/resources`（q/类型/tag/推荐/分页）；`/resources/[id]` 服务端按 slug 查 `resource` + `tags`，并记录浏览（`ViewTracker`/`views`）。
- 收藏：`favorites` GET/POST/PUT；PUT 用于本地收藏批量导入，`createMany({skipDuplicates:true})`。
- 行程：`trips` GET/POST，`trips/[id]` PATCH/DELETE；`Trip.items` 为 JSON；`/plan` 读取模板/分享参数，生成后写入 Trip。

### 7.3 AI 问答（RAG）

入口：`/ask` → `POST /api/chat/answer`（SSE，`runtime=nodejs`，`maxDuration=180`）→ `features/rag/pipeline.ts`。

1. **路由**：`routeQuestion` 判 general/live/knowledge；寒暄走 general，实时开放/余票/天气/价格/预约走 live，其余走 knowledge。
2. **检索**：BM25（top12）+ 向量（>0.35，top12）+ RRF（k=60）融合取 18 → 可选 rerank（失败保留 RRF）→ 去重取 8 → 父块补全（父块 ≤5000 字、public）。
3. **证据审查**：审计模型输出 `full/partial/none` + supported/missing/conflict；冲突先联网；none 才允许模型兜底。
4. **生成/校验**：claims ≤6，每条绑定 source + 逐字 quote；独立审核 `supported/complete/conflict`；失败最多重试 1 次；数字 token 必须出现在 quote。
5. **联网**：forced_search + citation，校验引用 ID/URL/白名单；冲突撤回本地答案并标注边界。
6. **流式**：只发布已核验内容，不流未验证草稿/思维链；SSE 10 秒心跳；`X-Accel-Buffering:no`；断开用 AbortController 中止联网/模型。
7. **索引**：`features/rag/ingest.ts` 生成 `.data/rag/index.json`；`store.ts` 按 mtime+size 缓存；SHA-256 内容指纹 + 父子分块 + embedding 版本复用 + 临时文件原子替换。
8. **限流**：`features/rag/limits.ts` 单进程 active≥4、12 次/分；`chat/answer` 另有访客按 IP 限流；匿名无 `sessionId` 可答但不落库，带 `sessionId` 必须登录。

`/admin/ai` 只读观察 chatSession/chatMessage；`/profile/history` 读登录用户会话。

### 7.4 图片识景

`/recognition` → `POST /api/recognition`（正文上限 9MB，`maxDuration=180`）→ `features/recognition/recognize.ts`。

- 前端压缩后上传；后端校验 JPG/PNG/WebP、≤6MB（路由层 9MB）。
- `qwen-vl` 返回对象/类别/置信度/视觉证据/关键词/inFuzhou 的 JSON；不在福州或置信度 <0.35 不生成讲解。
- 识别后检索本地知识库；讲解 claim 必须带引用、逐字引文、数字校验；证据不足时降级通用介绍或联网补充并标注来源。
- 提示词把图片/OCR 文本当数据，不执行其中指令；JSON 异常重试一次。

### 7.5 行程规划

`/plan` → `POST /api/itinerary/plan`（16KB 上限，`maxDuration=180`）→ 模型 + 模板/白名单校验。

- 输入天数/人群/节奏/兴趣；结合候选景点与收藏/浏览记录；校验天数、时间、景点白名单，失败重试一次。
- 地图：`POST /api/itinerary/map` 生成站点坐标；`GET /api/itinerary/map/image` 代理高德静态图（`max-age=86400`）。
- 分享：`POST /api/itinerary/share` 写 `SharedPlan` JSON 快照；`/plan?share=` 读取；分享不写回模板。

### 7.6 社区

- `/community`、`/community/[id]`、`/profile/posts` 为 SSR 直查 `communityPost`/`communityComment`/`userFollow`/点赞收藏；写操作走 `/api/community/*`。
- 发帖用 multipart（最多 6 图、单张 5MB）；写后用 `revalidatePath("/community")` 刷新 SSR 列表。
- 点赞/收藏/关注都是切换语义，依赖复合唯一键；重复/越权返回 403/409。
- 上传文件在 `public/uploads`，不提交；多实例部署需换成对象存储/共享盘。

### 7.7 商城 / 非遗

- `/shop` 一次取 `/api/shop/products?pageSize=100` 后前端筛选/排序；`/shop/[id]` 详情 + `POST /api/orders` 下单；`PATCH /api/orders/[id]` 模拟支付/取消。
- `/learn` 读 `/api/works`、`/api/classes`；报名/取消走 `/api/classes/[id]/enroll`（登录且 C）。
- 商户端 `/b/products`、`/b/orders`、`/b/studio` 管理商品、核销、作品/课程；核销用 `/api/merchant/orders/verify`。
- 金额单位为分；展示统一走 `features/merchant/data.ts` 的 `formatPrice`。
- 订单评价：`POST /api/orders/[id]/review`（单笔订单只能评价一次）；商品详情接口返回 `reviews`/`reviewStats`。
- 退款：订单的 `refundStatus` 为 NONE/REQUESTED/APPROVED/REJECTED，`refundRejectReason` 保存商户驳回原因；商户端处理退款，游客可见驳回原因，平台管理员在 `/admin/commerce` 审核，操作写入 `AuditLog`。
- 商户入驻：新商户 `merchantStatus=PENDING`，平台管理员在 `/admin/users` 审核/驳回；`guardMerchant` 拦截未通过入驻的商户；被驳回商户可通过 `/api/merchant/reapply` 重新提交资料，并支持 `/api/merchant/upload` 上传入驻凭证。
- 商户端订单/报名支持 CSV 导出（`orders/export`、`enrollments/export`）；`/b/layout` 服务端拦截，`MerchantShell` 统一导航。

### 7.8 票务与应急

- `/tickets`、`/tickets/[id]` 读 `/api/tickets*`，经 `features/tickets/resilience.ts` 内存 + Redis 缓存，响应头带 `X-Ticket-Cache`；公开只返回未来且 OPEN 的时段。
- `/tickets/[id]` → `POST /api/bookings`：限流（用户 6/10s、IP 20/10s、场次 100/1s）→ 并发准入（4 并发、120 排队、2s 超时）→ 事务内原生 `UPDATE ... WHERE bookedCount + n <= capacity` → 写 `TicketBooking`；失败 409/503。
- 取消 `PATCH /api/bookings/[id]` 回补库存；商户/景点核销分别用 `/api/merchant/orders/verify` 与 `/api/admin/bookings/verify`。
- `/help` 设施/天气走 `/api/help/*`；应急 `POST /api/help/emergency` 写 `EmergencyRequest`（8KB 上限）；TICKET_ADMIN 在 `/admin/emergency` 处置并显示待处理红点，`handleNote`/`handledByName`/`handledAt` 记录处置信息。
- 景点服务端支持编辑场馆信息、票务项目与场次时段（含单场次编辑接口 `/api/admin/tickets/[id]/slots/[slotId]`），修改前校验管理员权限与归属。

### 7.9 管理端

- `/admin/dashboard` 为 SSR 直查；其余治理页 fetch `/api/admin/*`，写后 `revalidatePath`。
- ADMIN 路由：`admin/{ai,commerce,content,users}`；TICKET_ADMIN 路由：`admin/{venues,tickets*,bookings*,emergency}`。
- `/admin/emergency` 同时保留平台治理入口与景点服务入口；平台管理员可查看协同应急工单。
- 管理员审核操作写 `AuditLog`；`/admin/users` 支持商户入驻审核，`/admin/commerce` 支持评价隐藏与退款审核。

---

## 8. API 与权限

### 8.1 路由分组（`app/api`，74 个 route.ts / 102 方法）

```text
auth/{login,register,logout,me,change-password}
chat/{answer,feedback,sessions,sessions/[id]}
resources; views; favorites; trips; trips/[id]
itinerary/{plan,map,map/image,share}
recognition
community/posts; community/posts/[id]
community/posts/[id]/{comments,like,favorite}
community/comments/[id]; community/follows
shop/products; shop/products/[id]
orders; orders/[id]; orders/[id]/review
classes; classes/[id]/enroll
tickets; tickets/[id]; bookings; bookings/[id]
merchant/{dashboard,products,products/[id],classes,classes/[id],
          works,works/[id],orders,orders/[id],orders/verify,orders/export,
          enrollments,enrollments/[id],enrollments/export,reapply,upload}
admin/{ai,commerce,content,users,venues,venues/[id],tickets,tickets/[id],
       tickets/[id]/slots,tickets/[id]/slots/[slotId],bookings,bookings/verify,
       emergency,content/posts/[id],content/comments/[id]}
help/{facilities,weather,emergency}
profile/summary; works; health
```

### 8.2 权限要点

- 公开：health、登录/注册、资源/作品/商品/票务目录、`help/{facilities,weather}`、`itinerary/{map,map/image,share}`、`recognition`、社区列表。
- 可选登录：orders/views/favorites/trips/classes/chat sessions/profile summary 在无会话时返回空/default。
- `guardVisitor()`：bookings、报名、社区写、订单 POST、行程写、views/favorites 写。
- `guardAdmin()` / `guardTicketAdmin()` / `guardAdminOrTicket()`：见 8.1 分组。
- `guardMerchant()`：B 端写接口要求商户审核通过；`merchant/*` 已统一补角色与入驻状态校验。
- `chat/answer` 匿名仅限无 `sessionId`；有历史会话必须登录。`itinerary/plan`/`help/emergency` 用 try/catch 可选登录。

### 8.3 约定

- 响应多为 `{ ok, data?, error? }`；列表 `data`，详情 `item`，登录态 `loggedIn`。
- 写操作后 `revalidatePath`；输入先做长度/格式/类型校验，再进 Prisma。
- origin 检查：chat/recognition/help emergency/itinerary 对 `Origin` 与 `req.nextUrl.origin` 比较（Nginx 反代下需注意 Host/Origin，不要用内部 127.0.0.1 误判）。
- 事务：票务/订单/社区计数等用 `prisma.$transaction`；票务库存用条件 UPDATE，不要先读后写。
- 请求体上限：chat/answer、itinerary/plan/map 16KB；help/emergency 8KB；itinerary/share 64KB；chat/feedback 2KB；recognition 9MB；社区图片 6 张/5MB。

---

## 9. 开发约定

1. **页面薄、组件厚**：`page.tsx` 负责路由/SSR 取数/重定向；交互与状态放 `features/<module>`，避免把大段 client 逻辑塞回 page。
2. **服务端/客户端边界**：默认 Server Component；需要状态/事件/浏览器 API 才加 `"use client"`；不要在 client 组件读取服务端密钥。
3. **模块注释**：每个源码文件顶部保留/新增 `@module-note`，写清路径、职责、协作接口；修改时同步注释。
4. **样式**：优先 Tailwind token/既有全局类；模块样式放 `features/<module>/*.module.css`；不要新增与主题冲突的硬编码色值。
5. **命名**：组件 PascalCase，函数/变量 camelCase，路由 kebab-case；路径别名 `@/*` 指向仓库根。
6. **数据库**：改模型必须新增 migration，不要直接改已应用迁移；`prisma/schema.prisma` 与数据库同步；生产不要 `db push`。
7. **安全**：所有写接口校验会话、角色、归属；不信任前端 role/merchantId；不把 key、密码、`.env`、上传文件提交。
8. **可访问性/中文文案**：按钮有可读标签；错误提示面向用户，不泄露内部堆栈/SQL。
9. **不要修改生成物**：`.next/`、`generated/prisma/`、`node_modules/`、`.data/`、`public/uploads/` 不作为源码提交。

---

## 10. 改动后的验证清单

```bash
npm run typecheck
npm run lint
npm run build          # 涉及构建配置/环境变量/路由时
npm run dev            # 手工验证受影响页面
```

- API 改动：至少用 `curl` 验证成功/未登录/越权/非法参数四类分支。
- 票务/订单改动：验证并发扣减、取消回补、重复核销。
- RAG 改动：`npm run rag:test`；涉及索引再跑 `npm run rag:ingest -- --vectors`。
- 部署改动：生产必须验证 HTTPS Cookie、SSE 不缓冲、图片上传大小、Nginx 反代 Origin。
- 提交前 `git status` 确认没有 `.env`、`.data`、上传文件、构建产物。

---

## 11. 已知约束与维护提示

- **RAG 数据不在仓库**：`fuzhou_rag/` 与 `.data/rag/index.json` 默认不入库；新环境必须复制知识库并重新 ingest，否则 `/ask` 降级/拒答。README 的“克隆即可用 AI”不成立。
- **地图需要两套 Key**：`AMAP_WEB_KEY`（服务端）与 `NEXT_PUBLIC_AMAP_JS_KEY`+安全密钥（浏览器）；`NEXT_PUBLIC_*` 构建时注入。
- **Secure Cookie**：登录/注册按请求的 `X-Forwarded-Proto`（缺失时用请求协议）设置 Cookie Secure；正式环境仍必须域名+HTTPS。
- **匿名问答**：不落库、不跨轮；前端会提示“未保存”；按 IP 限流，不能当登录态使用。
- **`crypto.randomUUID` 回退**：`lib/client-id.ts` 为 HTTP 非安全上下文保留 fallback，不要删除。
- **本地磁盘上传**：`public/uploads` 只适合单机；多实例/容器要换对象存储。
- **无 middleware**：权限是分散的；新增受保护页面必须自己在 layout/route 加守卫。
- **商户 API 守卫**：读取接口用 `guardMerchantRead()`，写接口用 `guardMerchant()`；新增/修改商户接口时要继续补齐角色与入驻状态校验。
- **构建内存**：Next 16 + Turbopack 在 1.7G 云机构建可能 OOM；生产构建建议 4G+ 或本地构建后上传 `.next`，不要反复在低内存机重试。

---

## 12. 项目修改记录.log 约定

每次改代码/配置/数据库结构，在根目录 `项目修改记录.log` **追加**（不覆盖历史），建议格式：

```text
[YYYY-MM-DD HH:mm] <type>: <一句话>
- 文件: path/a, path/b
- 原因: ...
- 影响: 页面/API/表/环境变量...
- 验证: npm run typecheck / lint / build / 手工步骤
```

类型用 `feat|fix|refactor|docs|chore|db|deploy`。如果改动影响本文件的结构、接口、环境变量或权限说明，必须同一提交内更新本文件。
