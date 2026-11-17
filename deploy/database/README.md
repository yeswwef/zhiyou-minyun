# 数据库导入说明

## 文件

- `zhiyou-mysql-export.sql`：从当前开发库 `zhiyou` 完整导出的结构 + 演示数据 + `_prisma_migrations`。
- 当前快照：**27 张物理表**（26 张业务表 + `_prisma_migrations`）、**483 行**数据。
- 包含：24 条文旅资源、16 件商城商品、6 门非遗体验课、社区/票务/应急等演示数据。

## 导入方式

### 方式 A：宝塔 phpMyAdmin（推荐）

1. 宝塔 → 数据库 → 添加数据库：
   - 数据库名：`zhiyou`
   - 用户名：`zhiyou`
   - 密码：使用强密码
   - 字符集：`utf8mb4`
2. 点击该库“管理”，进入 phpMyAdmin。
3. 选中 `zhiyou` 库 → 导入 → 选择 `zhiyou-mysql-export.sql` → 执行。
4. 导入完成后，在 SQL 中执行：
   ```sql
   SELECT COUNT(*) FROM resource;   -- 应为 24
   SELECT COUNT(*) FROM product;    -- 应为 16
   SELECT COUNT(*) FROM experienceclass; -- 应为 6
   ```

### 方式 B：命令行

```bash
mysql -u zhiyou -p zhiyou < /www/wwwroot/zhiyou-minyun/deploy/database/zhiyou-mysql-export.sql
```

## 重要说明

- 本 SQL **已包含表结构和数据**，导入后不需要再执行 `prisma migrate deploy`，否则会因表已存在而报错。
- 只需要生成 Prisma Client：
  ```bash
  npm run db:generate
  ```
- 如果不想用这份数据，改为空库重建：
  ```bash
  npx prisma migrate deploy
  SEED_DEMO_COMMUNITY=true SEED_DEMO_MERCHANT=true npx prisma db seed
  npm run db:seed:tickets
  ```
- 演示账号密码为 `demo123456`（以 seed 实际输出为准），上线前务必修改或删除演示账号。
- `_prisma_migrations` 也包含在导出中，是为了让 Prisma 认为迁移已执行；不要手工修改该表。
