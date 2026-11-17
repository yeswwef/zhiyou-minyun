# 智游闽韵 · 宝塔 Linux 部署手册

> 适用：宝塔 Linux 面板 9.x、Nginx、MySQL 8.0、Redis 7、Node.js 22（最低 20.9）。  
> 目标目录：`/www/wwwroot/zhiyou-minyun`，知识库目录与它同级：`/www/wwwroot/fuzhou_rag`。  
> 本文所有命令默认在项目根目录 `/www/wwwroot/zhiyou-minyun` 执行。  
> 路径说明：部署包根目录也放了 `env.production.example`、`ecosystem.config.cjs`、`database/`；如果你在**包根目录**执行，把命令里的 `deploy/` 前缀去掉即可。

---

## 0. 先看部署包结构

```text
智游闽韵-宝塔部署包-20261113/
├── 部署说明.md                     ← 本文件
├── env.production.example          ← 环境变量模板
├── nginx-zhiyou.conf.example       ← Nginx 反向代理示例
├── ecosystem.config.cjs            ← PM2 启动配置
├── database/
│   ├── zhiyou-mysql-export.sql     ← 27 张表、483 行演示数据
│   └── README.md                   ← 导入说明
├── zhiyou-minyun/                  ← Next.js 源码
└── fuzhou_rag/                     ← RAG 知识库源文件
```

`fuzhou_rag` 必须和 `zhiyou-minyun` 保持**同级**，因为默认 `RAG_SOURCE_DIR=../fuzhou_rag`；部署包已经按这个结构排好。

---

## 1. 服务器与宝塔准备

### 1.1 安装软件

宝塔 → 软件商店，安装：

| 软件 | 版本 |
| --- | --- |
| Nginx | 1.24+ |
| MySQL | 8.0 |
| Redis | 7.x |
| Node.js 版本管理器 | 安装 Node v22 LTS |
| PM2 管理器（可选） | 用于守护 Next.js |

> Node 必须 ≥ 20.9；推荐 22。Node 20 以下会在 `next build` 阶段报版本错误。

### 1.2 放行端口

- 安全组/防火墙放行 **80、443**；
- **不要**放行 3000、3306、6379 到公网；
- 3000 只给本机 Nginx 访问，MySQL/Redis 只监听 `127.0.0.1`。

### 1.3 创建站点目录

宝塔 → 网站 → 添加站点（纯静态即可，不用 PHP），把站点根目录设为：

```text
/www/wwwroot/zhiyou-minyun
```

然后用宝塔文件管理器把部署包上传到 `/www/wwwroot`，解压后确认：

```bash
ls /www/wwwroot
# fuzhou_rag  zhiyou-minyun
```

---

## 2. 创建数据库并导入

### 2.1 宝塔创建数据库

宝塔 → 数据库 → 添加数据库：

- 数据库名：`zhiyou`
- 用户名：`zhiyou`
- 密码：强密码（记下来）
- 字符集：`utf8mb4`

### 2.2 导入 SQL

推荐用 phpMyAdmin：

1. 点 `zhiyou` 库的“管理”；
2. 选中 `zhiyou`；
3. 导入 → 选择 `database/zhiyou-mysql-export.sql`；
4. 执行。

或者命令行：

```bash
mysql -u zhiyou -p zhiyou < /www/wwwroot/zhiyou-minyun/deploy/database/zhiyou-mysql-export.sql
```

导入后验证：

```sql
SELECT COUNT(*) FROM resource;        -- 24
SELECT COUNT(*) FROM product;         -- 16
SELECT COUNT(*) FROM experienceclass; -- 6
```

> 这份 SQL 已经包含表结构、演示数据和 `_prisma_migrations`。  
> **导入完整 SQL 后不要再执行 `prisma migrate deploy`**，否则会因表已存在报错；只需要 `npm run db:generate`（`npm run build` 会自动执行）。

---

## 3. 安装 Redis（票务缓存需要）

宝塔 → 软件商店 → Redis → 安装并启动。

```bash
redis-cli ping
# PONG
```

如果 Redis 设置了密码，`REDIS_URL` 要写成：

```env
REDIS_URL="redis://:你的Redis密码@127.0.0.1:6379/0"
```

没有密码就用：

```env
REDIS_URL="redis://127.0.0.1:6379/0"
```

> Qdrant 是可选的。没有 Qdrant 时 `VECTOR_BACKEND=auto` 会回退到本地索引，项目仍可启动；需要完整向量检索再装 Qdrant。

---

## 4. 配置环境变量

```bash
cd /www/wwwroot/zhiyou-minyun
cp deploy/env.production.example .env
nano .env
```

至少必须改这几项：

```env
DATABASE_URL="mysql://zhiyou:数据库密码@127.0.0.1:3306/zhiyou?charset=utf8mb4"
REDIS_URL="redis://127.0.0.1:6379/0"
AUTH_SECRET="至少32字节随机值"
DASHSCOPE_API_KEY="你的千问Key"
AMAP_WEB_KEY="高德Web服务Key"
NEXT_PUBLIC_AMAP_JS_KEY="高德JS API Key"
NEXT_PUBLIC_AMAP_SECURITY_CODE="高德安全密钥"
RAG_SOURCE_DIR="/www/wwwroot/fuzhou_rag"
RAG_DATA_DIR="/www/wwwroot/zhiyou-minyun/.data/rag"
```

生成 `AUTH_SECRET`：

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 重要：NEXT_PUBLIC_* 是构建时变量

`NEXT_PUBLIC_AMAP_JS_KEY`、`NEXT_PUBLIC_AMAP_SECURITY_CODE` 会被写进前端产物。  
**先填好 `.env`，再执行 `npm run build`**；改这两个值后必须重新 build，否则页面仍用旧 Key。

### 不要提交 `.env`

部署包不包含 `.env`/`.env.local`。如果服务器上已有旧的 `.env.local`，先确认没有覆盖生产配置，必要时删除或合并。

---

## 5. 安装依赖并构建

```bash
cd /www/wwwroot/zhiyou-minyun
node -v          # 应为 v22.x
npm ci
npm run build
```

`npm run build` 会先执行 `prisma generate`，再执行 `next build`。

如果 1GB 内存服务器构建被 OOM：

```bash
free -h
# 临时加 2G swap（示例，按实际磁盘调整）
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
```

构建成功后应有 `.next/` 目录。

---

## 6. 用 PM2 启动

### 方式 A：命令行 PM2（推荐）

```bash
cd /www/wwwroot/zhiyou-minyun
pm2 start deploy/ecosystem.config.cjs
pm2 save
pm2 startup
# 按 pm2 startup 输出的命令再执行一次
pm2 status
pm2 logs zhiyou-minyun --lines 100
```

`ecosystem.config.cjs` 的关键配置：

- `cwd: /www/wwwroot/zhiyou-minyun`
- `next start -p 3000 -H 127.0.0.1`
- 单进程 fork（Next.js 自己处理并发；多实例会增加内存）
- `max_memory_restart: 700M`

### 方式 B：宝塔 PM2 管理器

- 项目路径：`/www/wwwroot/zhiyou-minyun`
- 启动文件：`node_modules/next/dist/bin/next`
- 启动参数：`start -p 3000 -H 127.0.0.1`
- Node 版本：v22
- 环境变量：在 `.env` 中配置，PM2 启动时读取

启动后本机测试：

```bash
curl -s http://127.0.0.1:3000/api/health
```

返回 `db: "up"` 表示 Next.js 与 MySQL 已连通。

---

## 7. 配置 Nginx 反向代理

宝塔 → 网站 → 你的站点 → 设置 → 配置文件。

把 `nginx-zhiyou.conf.example` 里的 `location / { ... }` 贴到站点的 `server {}` 内，并把 `server_name` 换成你的域名。

最小可用示例：

```nginx
server {
    listen 80;
    server_name your-domain.com;
    client_max_body_size 12m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # SSE 流式输出必须关闭缓冲
        proxy_buffering off;
        proxy_cache off;
        proxy_read_timeout 300s;
        proxy_send_timeout 300s;
    }
}
```

然后在宝塔给站点申请 **Let's Encrypt SSL**，开启强制 HTTPS。

访问：

- `https://你的域名/`
- `https://你的域名/api/health`

---

## 8. 文件权限

Next.js 运行用户通常是 `www`。需要写权限的目录：

```bash
cd /www/wwwroot/zhiyou-minyun
mkdir -p public/uploads .data/rag
chown -R www:www public/uploads .data
chmod -R 775 public/uploads .data
```

只读代码目录不要给 777。  
`public/uploads` 存社区图片，`.data/rag` 存 RAG 索引，二者必须可写。

---

## 9. 验证清单

按顺序检查：

```bash
# 1. Node 进程
pm2 status
curl -s http://127.0.0.1:3000/api/health

# 2. 数据库表
mysql -u zhiyou -p zhiyou -e "SHOW TABLES;" | wc -l

# 3. Nginx
nginx -t
systemctl reload nginx

# 4. 页面
curl -I https://你的域名/
```

浏览器重点测试：

1. 首页、`/resources`、`/tickets`；
2. 登录（演示账号密码 `demo123456`）；
3. AI 问答是否逐字流式输出（SSE）；
4. `/help` 高德地图是否加载；
5. 上传社区图片，确认 `public/uploads` 有文件；
6. 识景上传 6MB 以内图片。

---

## 10. 更新版本

更新时保留 `.env`、`.data`、`public/uploads`，只替换代码：

```bash
cd /www/wwwroot/zhiyou-minyun
cp .env /www/backup/zhiyou.env.$(date +%F)
cp -r .data /www/backup/zhiyou-data.$(date +%F)
cp -r public/uploads /www/backup/zhiyou-uploads.$(date +%F)

# 上传新代码后
npm ci
npm run build
pm2 restart zhiyou-minyun
```

数据库结构有变化时，先在宝塔备份数据库，再按项目 README 执行迁移；不要直接覆盖生产库。

---

## 11. 常见问题

### 502 Bad Gateway

- `pm2 status` 是否 online；
- `curl http://127.0.0.1:3000` 是否通；
- Nginx `proxy_pass` 端口是否 3000；
- 看 `pm2 logs zhiyou-minyun`。

### `PrismaClientInitializationError` / 找不到 `generated/prisma`

```bash
npm run db:generate
pm2 restart zhiyou-minyun
```

### 数据库连接失败 `P1001`

- `.env` 的 `DATABASE_URL` 用户/密码/库名是否正确；
- MySQL 用户是否有 `zhiyou.*` 权限；
- 密码含 `@`、`#`、`:` 等字符时要 URL 编码；
- MySQL 是否监听 127.0.0.1:3306。

### 已导入 SQL，又执行 migrate 报错

导入完整 SQL 后不要执行 `prisma migrate deploy`。  
如果误执行，先确认没有改表，再用 `prisma migrate resolve` 或直接从备份恢复；不要盲目删表。

### AI 问答不是流式，或回答一次性出现

Nginx 必须：

```nginx
proxy_buffering off;
proxy_cache off;
```

并确认 `proxy_read_timeout` 不小于 300s。

### 上传图片 413

Nginx 加：

```nginx
client_max_body_size 12m;
```

### 地图空白

- `NEXT_PUBLIC_AMAP_JS_KEY` / `NEXT_PUBLIC_AMAP_SECURITY_CODE` 是否在 build 前配置；
- 高德控制台是否绑定域名/白名单；
- 改完重新 `npm run build`。

### 构建内存不足

加 swap，或在宝塔临时把 Node 内存调大：

```bash
NODE_OPTIONS=--max-old-space-size=2048 npm run build
```

---

## 12. 上线安全

- 修改/删除演示账号，尤其是 `demo123456`；
- `AUTH_SECRET` 必须随机且足够长；
- MySQL、Redis 设置强密码，只监听本机；
- 不把 3000/3306/6379 暴露到公网；
- 开启 HTTPS；
- 定期备份数据库和 `public/uploads`；
- 不要把 `.env`、数据库密码、API Key 提交到 GitHub。

---

## 13. 交付物清单

| 文件 | 用途 |
| --- | --- |
| `zhiyou-minyun/` | Next.js 源码 |
| `fuzhou_rag/` | RAG 知识库源文件 |
| `database/zhiyou-mysql-export.sql` | 27 张表 + 483 行演示数据 |
| `env.production.example` | 生产环境变量模板 |
| `nginx-zhiyou.conf.example` | Nginx 反向代理/SSE 配置 |
| `ecosystem.config.cjs` | PM2 配置 |
| `deploy/database/README.md` | 数据库导入与迁移说明 |
