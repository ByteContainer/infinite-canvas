# PEBOZ Studio V1 架构施工文档

> **文档用途**：作为 PEBOZ Studio 基于上游开源项目 [`basketikun/infinite-canvas`](https://github.com/basketikun/infinite-canvas) 1.0 重新起步的 V1 工程总蓝图，可直接放入 Git 仓库作为 `docs/ARCHITECTURE-V1.md` 指导研发落地。
> **核心定位**：B 端多人企业级视觉生产中台（私有化 Docker Compose 部署为主）。
> **技术栈**：pnpm Monorepo + React 19 / Vite 7 / Tailwind CSS + Node.js 22+ / TypeScript + PostgreSQL 16 + S3 / RustFS。

---

## 1. 架构原则与 V1 范围边界

### 1.1 三条架构铁律

1. **上游创作内核只读隔离**：`packages/workbench`、`packages/model-runtime`、`packages/plugin-sdk`、`agent-plugins` 原则上不写业务硬编码；保留上游原生无限画布、对话助手、提示词库、MCP/Agent 工具与插件机制，确保后续可低冲突同步上游 1.x 更新。
2. **企业能力外围独立成包**：所有多租户、鉴权、S3 存储、模型托管、RMB 钱包计费与并发任务队列均落在独立包（`packages/enterprise-api`、`packages/enterprise-ui`、`plugins/peboz-theme`），单文件严格控制在 500 行以内，杜绝旧分支 102 KB 单文件 `models.ts` 与 34 个增量补丁 SQL 的技术债。
3. **前端克制精修而非推翻重做**：保留上游原生画布与核心交互骨架，仅通过主题令牌与企业壳层去除粗糙感与 AI 感，统一单色极简（浅色纸白 / 深色炭黑）视觉秩序。

### 1.2 V1 核心闭环 vs V2 延后范围

| 模块 | V1 首发（核心闭环） | 延后至 V2 |
| --- | --- | --- |
| 账号与权限 | 本地账号注册/审批、首次部署管理员初始化、Session 鉴权、双维度限流 | 企业 SSO / OIDC / 飞书钉钉登录 |
| 多工作区 | 个人工作区 + 团队工作区、角色（管理员/成员/只读）、邀请链接、项目归属 | 跨工作区组织架构树 |
| 云端资产 | S3 / RustFS 流式/预签名上传、体积与 MIME 白名单、引用计数与孤儿 GC | 智能标签检索、CDN 多区域分发 |
| 模型渠道与定价 | 服务端托管密钥、渠道目录拉取（预览）与导入（启用）分离、RMB 规格定价表 | 多渠道自动故障转移与智能比价路由 |
| 钱包与并发任务 | 查看费用 → 预留上限 → 并发执行 → 实际扣费并释放差额、在途任务核对、成员/模型月度限额 | 支付宝/微信自动回调对账（V1 支持管理员入账/对公核销） |
| 审片与交付 | 不纳入 V1 核心路径（保持架构表结构预留） | 版本对比、节点批注、外部客户只读审片链接、流式 ZIP 交付 |

---

## 2. Monorepo 目录结构与上游隔离规范

```text
peboz-studio/
├── apps/
│   ├── web/                       # 上游 Web 入口（仅保留极薄的企业壳层挂载点）
│   ├── cli/                       # 上游原生（不修改）
│   ├── desktop/                   # 上游原生（不修改）
│   └── docs/                      # 上游原生（不修改）
├── packages/
│   ├── workbench/                 # 上游核心工作台（只读红线，不改业务逻辑）
│   ├── plugin-sdk/                # 上游插件 SDK（不修改）
│   ├── model-runtime/             # 上游模型运行时（不修改）
│   ├── shared/                    # 上游共享类型（不修改）
│   ├── enterprise-api/            # [新增] V1 企业后端服务（Fastify/Hono + pg + S3）
│   │   ├── sql/
│   │   │   └── 001_v1_init.sql    # 一次性收敛的干净初始化 Schema
│   │   └── src/
│   │       ├── config.ts          # 环境变量强校验（zod）
│   │       ├── db.ts              # pg 连接池与事务工具
│   │       ├── modules/
│   │       │   ├── auth/          # 登录、注册、首次初始化、限流、非事务 scrypt
│   │       │   ├── workspaces/    # 工作区隔离、成员权限、邀请链接
│   │       │   ├── assets/        # S3 预签名/流式上传、MIME 校验、孤儿 GC
│   │       │   ├── channels/      # 渠道管理、目录拉取、模型导入、RMB 规格定价
│   │       │   ├── billing/       # 钱包余额、报价估算、预留/结算/释放账本、限额
│   │       │   ├── tasks/         # 任务提交、SKIP LOCKED 并发 Worker、在途核对
│   │       │   └── audit/         # 统一审计日志写入与查询
│   │       ├── server.ts          # HTTP API 进程入口
│   │       └── worker.ts          # 独立并发 Worker 进程入口
│   └── enterprise-ui/             # [新增] V1 企业前端壳层与管理页面
│       └── src/
│           ├── shell/             # 登录/审批页、工作区切换器、余额胶囊、报价确认弹窗
│           ├── pages/             # 钱包账单、任务中心、团队协作、企业管理后台
│           └── api/               # 类型安全的企业后端 SDK
├── plugins/
│   ├── themes/                    # 上游原生主题插件
│   └── peboz-theme/               # [新增] PEBOZ 单色极简视觉精修插件（基于 @infinite-canvas/plugin-sdk）
└── deploy/
    ├── docker-compose.yml         # 私有化一键部署编排
    ├── Dockerfile.api             # API / Worker 镜像
    ├── Dockerfile.web             # 前端静态资源 + Nginx 镜像
    └── nginx.conf                 # 反向代理、上传体积上限与安全响应头
```

### 上游零侵入挂载规则

- **前端路由挂载**：仅在 `apps/web/src/router.tsx` 保留单一入口文件引入 `@peboz/enterprise-ui` 的 `EnterpriseShell` 与企业路由表；所有自定义业务组件留在 `packages/enterprise-ui`。
- **样式精修挂载**：利用上游 `packages/workbench/src/styles/globals.css` 已支持的 `:root[data-workbench-palette]` 与 CSS 变量（`--card`、`--workbench-elevated-panel`、`--workbench-elevated-text` 等），通过 `plugins/peboz-theme` 注入单色极简令牌，不直接修改 `packages/workbench` 下的 `.css` 或 `.tsx` 文件。
- **插件权限策略**：保留上游插件运行时与 MCP 能力，但在企业后端增加 `allowed_plugins` 白名单配置接口，由平台管理员按需开放，而非硬编码禁用。

---

## 3. 精简 PostgreSQL 16 完整初始化 DDL

将旧分支的 34 个增量补丁收敛为 1 份干净、自洽的 `001_v1_init.sql`。所有金额统一以 **人民币「分」（`BIGINT`，单位：分，1 元 = 100 分，或 0.01 分即厘 `10000 = ¥1.00` 以支持 ¥0.006 级别单价）** 存储。下文采用 **「毫」（`BIGINT`，`10000 = ¥1.00`，精度 `¥0.0001`）**，彻底消除浮点误差并完整兼容低价生图模型。

```sql
-- =====================================================================
-- PEBOZ Studio V1 Clean Schema (PostgreSQL 16)
-- 金额单位：毫 (10000 = ¥1.00, 100 = ¥0.01, 1 = ¥0.0001)
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------
-- 1. 身份认证与工作区隔离
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           TEXT NOT NULL UNIQUE,
  display_name    TEXT NOT NULL,
  password_hash   TEXT NOT NULL,                 -- scrypt 格式，绝不在 DB 事务内计算
  platform_role   TEXT NOT NULL DEFAULT 'user'   CHECK (platform_role IN ('platform_admin', 'user')),
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'disabled')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash      TEXT NOT NULL UNIQUE,
  expires_at      TIMESTAMPTZ NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sessions_user_expires ON sessions(user_id, expires_at);

CREATE TABLE workspaces (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  kind            TEXT NOT NULL CHECK (kind IN ('personal', 'team')),
  owner_user_id   UUID NOT NULL REFERENCES users(id),
  monthly_cap_m   BIGINT,                        -- 工作区月度消费上限（毫），NULL 表示不限
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE workspace_members (
  workspace_id    UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role            TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  monthly_cap_m   BIGINT,                        -- 成员个人月度限额（毫）
  joined_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);

CREATE TABLE workspace_invitations (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  token_hash      TEXT NOT NULL UNIQUE,
  role            TEXT NOT NULL CHECK (role IN ('admin', 'member', 'viewer')),
  created_by      UUID NOT NULL REFERENCES users(id),
  expires_at      TIMESTAMPTZ NOT NULL,
  used_count      INT NOT NULL DEFAULT 0,
  max_uses        INT NOT NULL DEFAULT 20,
  revoked_at      TIMESTAMPTZ
);

CREATE TABLE projects (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  owner_user_id   UUID NOT NULL REFERENCES users(id),
  title           TEXT NOT NULL,
  cover_asset_id  UUID,
  canvas_doc      JSONB NOT NULL DEFAULT '{}'::jsonb,
  version         INT NOT NULL DEFAULT 1,
  archived_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_projects_workspace_updated ON projects(workspace_id, updated_at DESC);

-- ---------------------------------------------------------------------
-- 2. S3 / RustFS 云端资产与孤儿 GC 引用计数
-- ---------------------------------------------------------------------
CREATE TABLE assets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  uploader_id     UUID REFERENCES users(id),
  object_key      TEXT NOT NULL UNIQUE,
  mime_type       TEXT NOT NULL,
  media_kind      TEXT NOT NULL CHECK (media_kind IN ('image', 'video', 'audio', 'file')),
  size_bytes      BIGINT NOT NULL CHECK (size_bytes > 0),
  width           INT,
  height          INT,
  duration_ms     INT,
  sha256          TEXT,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'deleting')),
  ref_count       INT NOT NULL DEFAULT 0 CHECK (ref_count >= 0),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- 供孤儿 GC 定时任务高效扫描：创建超过宽限期且 ref_count = 0 的资产
CREATE INDEX idx_assets_gc ON assets(status, ref_count, created_at);
CREATE INDEX idx_assets_workspace_kind ON assets(workspace_id, media_kind, created_at DESC);

-- ---------------------------------------------------------------------
-- 3. 统一模型渠道与 RMB 规格定价
-- ---------------------------------------------------------------------
CREATE TABLE model_channels (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  provider_type   TEXT NOT NULL,                 -- openai_compat / volcengine_ark / minimax / custom
  base_url        TEXT NOT NULL,
  api_key_enc     TEXT NOT NULL,                 -- AES-256-GCM 服务端密文存储
  enabled         BOOLEAN NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE models (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id      UUID NOT NULL REFERENCES model_channels(id) ON DELETE CASCADE,
  raw_model_id    TEXT NOT NULL,                 -- 上游原始模型 ID，如 doubao-seedream-5-5
  display_name    TEXT NOT NULL,                 -- 面向创作者的展示名，如 Seedream 5.5
  modality        TEXT NOT NULL CHECK (modality IN ('image', 'video', 'text', 'audio')),
  source          TEXT NOT NULL CHECK (source IN ('provider', 'manual', 'preset')),
  enabled         BOOLEAN NOT NULL DEFAULT true,
  monthly_cap_m   BIGINT,                        -- 单模型全平台/默认月度限额
  capabilities    JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (channel_id, raw_model_id)
);

CREATE TABLE model_prices (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id        UUID NOT NULL REFERENCES models(id) ON DELETE CASCADE,
  spec_key        TEXT NOT NULL,                 -- 如 image:2k / image:4k / video:1080p:5s
  unit_price_m    BIGINT NOT NULL CHECK (unit_price_m >= 0),
  reserve_mult    NUMERIC(4,2) NOT NULL DEFAULT 1.50 CHECK (reserve_mult >= 1.00),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (model_id, spec_key)
);

-- ---------------------------------------------------------------------
-- 4. 工作区钱包与不可变资金账本
-- ---------------------------------------------------------------------
CREATE TABLE wallets (
  workspace_id    UUID PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  available_m     BIGINT NOT NULL DEFAULT 0 CHECK (available_m >= 0),
  reserved_m      BIGINT NOT NULL DEFAULT 0 CHECK (reserved_m >= 0),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE wallet_ledger (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id         UUID REFERENCES users(id),
  task_id         UUID,
  entry_type      TEXT NOT NULL CHECK (entry_type IN (
    'topup', 'trial_grant', 'reserve', 'settle', 'release', 'refund', 'adjust'
  )),
  delta_avail_m   BIGINT NOT NULL DEFAULT 0,
  delta_resv_m    BIGINT NOT NULL DEFAULT 0,
  balance_after_m BIGINT NOT NULL,
  note            TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT UNIQUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_ledger_workspace_time ON wallet_ledger(workspace_id, created_at DESC);

-- ---------------------------------------------------------------------
-- 5. 租户级并发任务队列（彻底取代全局串行锁）
-- ---------------------------------------------------------------------
CREATE TABLE tasks (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  project_id      UUID REFERENCES projects(id) ON DELETE SET NULL,
  user_id         UUID NOT NULL REFERENCES users(id),
  model_id        UUID NOT NULL REFERENCES models(id),
  spec_key        TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'queued', 'running', 'succeeded', 'failed', 'needs_reconcile', 'cancelled'
  )),
  request_payload JSONB NOT NULL,
  provider_job_id TEXT,
  result_assets   JSONB NOT NULL DEFAULT '[]'::jsonb,
  estimated_m     BIGINT NOT NULL,
  reserved_m      BIGINT NOT NULL,
  charged_m       BIGINT,                        -- NULL 表示供应商未返回回执（界面显示「未知」）
  released_m      BIGINT NOT NULL DEFAULT 0,
  error_message   TEXT,
  locked_by       TEXT,
  locked_at       TIMESTAMPTZ,
  attempts        INT NOT NULL DEFAULT 0,
  next_run_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at     TIMESTAMPTZ
);
-- 支撑 SKIP LOCKED 并发抢占与工作区列表查询
CREATE INDEX idx_tasks_queue_pickup ON tasks(status, next_run_at, created_at) WHERE status = 'queued';
CREATE INDEX idx_tasks_workspace_time ON tasks(workspace_id, created_at DESC);

-- ---------------------------------------------------------------------
-- 6. 企业审计日志
-- ---------------------------------------------------------------------
CREATE TABLE audit_logs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id   UUID REFERENCES users(id),
  workspace_id    UUID REFERENCES workspaces(id),
  action          TEXT NOT NULL,
  target_type     TEXT NOT NULL,
  target_id       TEXT,
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_time ON audit_logs(created_at DESC);
```

---

## 4. 核心 API 契约、状态机与 P0 根治方案

### 4.1 核心 REST API 契约（`/api/v1/*`）

| 领域 | 关键端点 | 关键约束与行为 |
| --- | --- | --- |
| 认证与引导 | `POST /auth/setup`、`POST /auth/register`、`POST /auth/login`、`POST /auth/logout` | 密码 `scrypt` 计算必须在事务外执行；登录/注册/初始化强制限流（如 10 次/分钟/IP）；`setup` 仅在 `users` 为空时校验 `INITIAL_ADMIN_SETUP_CODE` 生效 |
| 工作区与成员 | `GET /workspaces`、`POST /workspaces`、`POST /workspaces/:id/invitations`、`PATCH /workspaces/:id/members/:uid` | 所有业务查询强制从 Session + `workspace_members` 校验租户归属，拒绝跨工作区越权读写 |
| 云端资产 | `POST /assets/presign`、`POST /assets/:id/complete`、`GET /assets/:id/download` | 严格限制单文件体积（图片 ≤ 25 MB，视频 ≤ 300 MB，音频 ≤ 50 MB）与 MIME 白名单；前端直传 RustFS/S3，不经过 Node 内存缓冲 |
| 渠道与定价 | `POST /admin/channels/:id/fetch-catalog`、`POST /admin/channels/:id/import-models`、`PUT /admin/models/:id/prices` | **目录拉取与导入严格分离**：`fetch-catalog` 只读返回上游列表，不落库；管理员勾选后由 `import-models` 写入 `models` |
| 报价与生成 | `POST /tasks/quote`、`POST /tasks`、`GET /tasks/:id`、`POST /tasks/:id/reconcile` | 先调 `quote` 返回模型名、原始 ID、像素、`预估费用`、`预留上限` 与可用余额；用户点「确认生成」后原子扣减 `available_m` 计入 `reserved_m` |
| 钱包与限额 | `GET /wallets/current`、`GET /wallets/ledger`、`POST /admin/wallets/:wsId/topup`、`PUT /workspaces/:id/limits` | 余额变更全部通过带 `idempotency_key` 的数据库事务完成，禁止无流水直接改余额 |

### 4.2 钱包预留与并发任务状态机

```text
[前端点「查看费用」]
        │  POST /tasks/quote（只读计算，不锁资金）
        ▼
[弹出确认生成弹窗] ── 取消 ──► 完整保留草稿与参考图
        │
   确认生成 (POST /tasks)
        ▼  同一事务：校验余额 + 成员/模型月度限额 + available_m -= reserved_m + reserved_m += reserved_m + 插入 tasks(queued)
   ┌──────────┐
   │  queued  │ ◄── Worker 并发池通过 FOR UPDATE SKIP LOCKED 抢占（按 workspace 限并发）
   └────┬─────┘
        ▼
   ┌──────────┐
   │ running  │ ── 独立 try/catch 隔离单任务异常，绝不 process.exit 拖垮 Worker
   └────┬─────┘
        ├── 成功且拿到回执 ──► succeeded（按 actual 结算，释放 reserved_m - actual）
        ├── 明确失败 ────────► failed（actual = ¥0，全额释放 reserved_m）
        └── 上游超时/无回执 ─► needs_reconcile（charged_m = NULL 展示「未知」，保留预留待人工/定时核对）
```

### 4.3 Worker 并发抢占核心 SQL（根治 P0 全局串行锁）

```sql
WITH candidate AS (
  SELECT t.id
  FROM tasks t
  WHERE t.status = 'queued'
    AND t.next_run_at <= now()
    AND (
      SELECT count(*) FROM tasks r
      WHERE r.workspace_id = t.workspace_id AND r.status = 'running'
    ) < $max_concurrency_per_workspace
  ORDER BY t.created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT $batch_size
)
UPDATE tasks t
SET status = 'running',
    locked_by = $worker_id,
    locked_at = now(),
    attempts = t.attempts + 1
FROM candidate c
WHERE t.id = c.id
RETURNING t.*;
```

### 4.4 旧分支 4 个 P0 风险根治对照

| 旧分支 P0 风险 | V1 根治措施 |
| --- | --- |
| 全局 Advisory Lock + 串行 `await` 导致全平台阻塞，异常直接退出 Worker | 独立 `worker.ts` 进程 + `FOR UPDATE SKIP LOCKED` 并发池 + 单工作区并发配额 + 任务级异常隔离与超时心跳回收 |
| Nginx `client_max_body_size 0` + 无上限上传 + 无孤儿资产 GC | Nginx 限 320 MB + S3 预签名直传条件限制 + `assets.ref_count` 引用计数 + 每小时清理超 24h 无引用孤儿文件 |
| 事务内执行 32 MiB `scrypt` 耗尽连接池 + 鉴权无防爆破限流 | `scrypt` 移至 DB 事务外异步执行 + Redis/内存令牌桶限流（IP + 账号）+ 请求体严格长度校验 |
| ZIP 导出全量读入内存并占住 DB 事务 | V1 聚焦核心闭环不引入同步打包；V2 上线审片交付时直接采用 S3 流式管道（`archiver` 边读边响应，零事务占用） |

---

## 5. 前端克制视觉精修与企业壳层规范

### 5.1 视觉精修边界（零推翻上游布局）

在 `plugins/peboz-theme` 中通过 `:root[data-workbench-palette]` 覆盖以下核心令牌，保留上游原画布操作与布局习惯，仅消除杂乱边框、霓虹高饱和色和 AI 感渐变：

| 令牌用途 | 浅色模式（默认） | 深色模式（炭黑） | 约束说明 |
| --- | --- | --- | --- |
| 主背景 `--bg` | `#FAFAFA` | `#0E0E0F` | 纸白 / 绒面炭黑，无彩色渐变底 |
| 卡片与面板 `--card` | `#FFFFFF` | `#171719` | 极细描边 `rgba(0,0,0,0.07)` / `rgba(255,255,255,0.08)` |
| 悬浮层 `--workbench-elevated-panel` | `rgba(255,255,255,0.93)` | `rgba(23,23,26,0.92)` | 轻度毛玻璃 + 克制投影，文字对比度 ≥ 7:1 |
| 主交互按钮 `--ink` | `#111111`（白字） | `#F5F5F7`（黑字） | 单色墨黑主按钮，零霓虹强调色 |
| 语义微提示（仅圆点/金额） | 绿 `#1E7A52` / 琥珀 `#A66A15` / 红 `#B8372C` | 绿 `#46B583` / 琥珀 `#D99B43` / 红 `#E06257` | 禁止使用大面积高饱和彩底标签 |

### 5.2 企业壳层核心交互契约

- **统一中文动作文案**：`查看费用`、`确认生成`、`下载原件`、`查看原任务`、`加入当前画布`、`作为参考继续`；零金额显示 `¥0`，供应商未返回回执显示 `未知`。
- **创作者模型选择器**：第一行显示模型展示名（如 `Seedream 5.5`），第二行静默显示所属渠道名（如 `火山引擎方舟 · 企业主渠道`），隐藏技术字段给管理后台。
- **画幅比例选择器**：先选可视化比例框（实时形变预览 + 像素尺寸），再选清晰度（`2K` / `4K`）与张数/时长；画廊与对话输出严格保持作品原始宽高比，不强制裁切。
- **报价确认弹窗**：点击 `查看费用` 后展示模型名、原始模型 ID、画幅与像素、预估费用、预留上限与当前工作区可用余额；点击取消时完整保留当前提示词与参考图。

---

## 6. 私有化 Docker Compose 部署与上游同步 SOP

### 6.1 Docker Compose 服务拓扑

```yaml
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: peboz
      POSTGRES_USER: peboz
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
    volumes:
      - pg_data:/var/lib/postgresql/data
      - ../packages/enterprise-api/sql/001_v1_init.sql:/docker-entrypoint-initdb.d/001_v1_init.sql:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U peboz"]
      interval: 5s
      retries: 10

  rustfs:
    image: rustfs/rustfs:latest
    environment:
      RUSTFS_ACCESS_KEY: ${S3_ACCESS_KEY}
      RUSTFS_SECRET_KEY: ${S3_SECRET_KEY}
    volumes:
      - s3_data:/data

  api:
    build:
      context: ..
      dockerfile: deploy/Dockerfile.api
    command: ["node", "packages/enterprise-api/dist/server.js"]
    env_file: .env
    depends_on:
      postgres: { condition: service_healthy }

  worker:
    build:
      context: ..
      dockerfile: deploy/Dockerfile.api
    command: ["node", "packages/enterprise-api/dist/worker.js"]
    env_file: .env
    depends_on:
      postgres: { condition: service_healthy }

  web:
    build:
      context: ..
      dockerfile: deploy/Dockerfile.web
    ports:
      - "8080:80"
    depends_on: [api]

volumes:
  pg_data:
  s3_data:
```

`deploy/nginx.conf` 关键安全配置：
- `client_max_body_size 320m;`（明确上限，替代旧版 `0`）。
- `/api/` 转发至 `api:3001`，`/s3/`（可选内网反代预签名域名）转发至 `rustfs:9000` 并开启 `proxy_request_buffering off;` 实现真流式传输。

### 6.2 定期同步上游 `basketikun/infinite-canvas` SOP

```bash
# 1. 初始化时绑定上游远端
git remote add upstream https://github.com/basketikun/infinite-canvas.git

# 2. 每次同步前切出独立同步分支
git fetch upstream
git checkout -b chore/sync-upstream-$(date +%Y%m%d)
git merge upstream/main

# 3. 冲突检查原则：
#    - packages/workbench/**、packages/plugin-sdk/** 冲突优先采纳 upstream（--theirs）
#    - 仅检查 apps/web/src/router.tsx 壳层挂载点是否受影响
pnpm install --frozen-lockfile
pnpm -r typecheck && pnpm build:web
```

### 6.3 V1 四阶段实施与验收清单

1. **阶段 1（基座与鉴权）**：干净克隆上游 1.0，落地 `001_v1_init.sql` 与 `docker-compose.yml`，验收首次部署初始化口令、注册审批、登录限流、个人/团队工作区切换。
2. **阶段 2（资产、渠道与并发计费）**：落地 S3 预签名上传与孤儿 GC、管理后台渠道目录拉取/导入与 RMB 定价、钱包报价预留/结算/释放账本与 `SKIP LOCKED` 并发 Worker，压测多工作区同时生图不互相阻塞。
3. **阶段 3（主题精修与企业壳层）**：落地 `plugins/peboz-theme` 单色极简视觉精修与 `packages/enterprise-ui` 壳层页面（登录、钱包、任务中心、团队、管理后台），验收浅色/深色对比度与报价取消保留草稿。
4. **阶段 4（灰度与 V2 准备）**：跑通 `git merge upstream/main` 演练验证零业务冲突；在工作区与资产稳定后，平滑扩展 V2 版本评审、外部客户只读审片与流式 ZIP 交付模块。
