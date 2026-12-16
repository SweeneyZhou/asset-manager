# 个人资产管理（V1.1 第一轮：核心对账闭环 + 未来视图）

单用户自用的个人资产管理应用，按《个人资产管理系统 软件开发设计书 V1.1》实现**第一轮范围（1 + 2）**：

- **核心对账闭环**：账户管理（资产 / 负债）、余额快照（实时余额 + 时间戳）、流水手动录入、账户间同日成对转账、区间对账与差额归因。
- **未来视图**：时间轴（年 / 月 / 日窗口与粒度）、收入计划（可改实际到账日期与金额）、分期计划（期数、手续费、扣款日顺延、实际还款、余额充足性）、按未来收支做余额推演并提示透支风险。

外围保持最小：登录沿用骨架的可配置简单密码；分类使用设计书附录 D 预置分类；设置 / 分类维护 / 提醒 / 导入导出未实现（不在本轮范围）。

## 一、技术栈与结构

| 层次 | 选型 |
| --- | --- |
| 后端 | Spring Boot 3.3.5 / Java 17 / Maven，Spring Data JPA + Flyway |
| 数据库 | PostgreSQL 15 |
| 前端 | React 18 + TypeScript 5 + Vite 5 + React Router 6 + Ant Design 5（日期统一用 dayjs） |
| 部署 | Docker Compose：Nginx + Spring Boot + PostgreSQL |

```
backend/src/main/java/com/assetmanager/
├── controller/     Account / Transaction / Reconciliation / Timeline / Installment / IncomePlan / Dashboard / Auth
├── service/        Account、Snapshot、Transaction、Reconciliation、Timeline、Installment、IncomePlan、Projection、Dashboard
├── recon/          ReconciliationEngine（纯函数对账引擎，含单测）
├── domain/         实体与枚举（11 张表）
├── repository/     Spring Data JPA
├── dto/            按领域分组的 record（金额全部 String）
├── config/         Security（简单密码）、Jackson（金额字符串 / 时间 +08:00）、requestId
└── common/         统一响应 ApiResponse、业务异常、金额时间口径、校验

backend/src/main/resources/db/migration/
├── V1__baseline.sql        骨架元数据表
├── V2__v1_core.sql         业务表（账户/快照/分类/流水/对账/归因/分期/收入计划/审计）
└── V3__seed_categories.sql 附录 D 预置分类（15 出项 + 9 进项）

frontend/src/
├── api/            client（统一请求 + Basic 鉴权头）、types
├── pages/          总览 / 时间轴 / 账户 / 账户详情 / 分期 / 分期详情 / 收入计划 / 我的 / 登录
├── components/     PageHeader、Modal、Field、Badge，forms/ 下 6 个录入表单
├── hooks/          useAsync
└── utils/format.ts 金额与日期展示
```

## 二、本地启动

前置：JDK 17+、Maven 3.9+、Node 18+、PostgreSQL 15。

```bash
# 1. 数据库（或用本机已装的 PostgreSQL 建库）
docker run -d --name asset-postgres \
  -e POSTGRES_DB=asset_manager -e POSTGRES_USER=asset -e POSTGRES_PASSWORD=asset_local_pwd \
  -p 5432:5432 postgres:15-alpine

# 2. 后端（Flyway 自动建表）
cd backend
export DB_URL=jdbc:postgresql://localhost:5432/asset_manager
export DB_USERNAME=asset
export DB_PASSWORD=asset_local_pwd
mvn spring-boot:run          # http://localhost:8080

# 3. 前端
cd frontend
npm install
npm run dev                  # http://localhost:8000
```

前端默认把 `/api` 代理到 `http://localhost:8080`（`VITE_DEV_PROXY_TARGET` 可改）。
未开启鉴权时直接进入应用；开启后先看到登录页。

## 三、Windows 启动（CMD 脚本）

`backend/start.cmd` 与 `frontend/start.cmd` 用于 Windows 双击启动。两个脚本都只检查运行环境，**不会安装 Node/npm/JDK/Maven 本身**；`frontend/start.cmd` 会在首次启动或依赖清单变化时自动执行 `npm install` 安装前端依赖，装完再启动。

前置环境（需自行安装并加入 PATH）：

| 脚本 | 检查项 | 要求 |
| --- | --- | --- |
| `backend/start.cmd` | `java` | JDK 17 或更高 |
| `backend/start.cmd` | `mvn` | Maven 3.x |
| `frontend/start.cmd` | `node` | Node.js 18 或更高 |
| `frontend/start.cmd` | `npm` | 随 Node.js 安装 |

使用步骤：

1. 先启动 PostgreSQL（默认 `localhost:5432`，连接串见下文「配置项」）。
2. 双击 `backend/start.cmd`，检查通过后执行 `mvn spring-boot:run`，后端监听 8080。
3. 首次双击 `frontend/start.cmd` 会自动执行 `npm install` 安装前端依赖（`node_modules` 缺失、缺少 `vite`，或 `package.json` / `package-lock.json` 与上次安装快照不一致时触发），安装成功后自动继续启动。
4. 双击 `frontend/start.cmd`，执行 `npm run dev`，前端监听 8000。

脚本行为：

- 首行 `chcp 65001` 切换 UTF-8 输出，`cd /d "%~dp0"` 保证在脚本所在目录执行，双击不依赖当前目录。
- 缺少 `java` / `mvn` / `node` / `npm`，或版本低于要求时输出中文安装提示，并以退出码 1 结束；出错分支带 `pause`，双击时窗口不会闪退。
- 前端依赖自动安装：`node_modules` 不存在、`node_modules\vite` 缺失，或 `package.json` / `package-lock.json` 内容与安装快照不一致时，先执行 `npm install`；快照放在 `node_modules\.install-state`（两个清单文件的副本），安装成功后更新。`npm install` 失败会输出错误、`pause` 并以退出码 1 结束，不会继续启动。
- 端口与数据库配置沿用原有环境变量，脚本内不写死密码。脚本不设置任何变量，需要覆盖默认值时，先在同一个命令行窗口 `set` 后再运行：

```
cd /d D:\path\to\project
set DB_URL=jdbc:postgresql://localhost:5432/asset_manager
set DB_USERNAME=asset
set DB_PASSWORD=你的密码
backend\start.cmd
```

双击启动无法预先 `set`，建议把变量配置到系统环境变量，或按上面方式在命令行窗口内运行脚本。

> 说明：当前开发环境为 Linux，无法实际执行 `.cmd`，仅完成静态检查（UTF-8 无 BOM + CRLF 换行、括号与标签闭合、依赖安装分支与退出码齐全、无硬编码密码），**未在 Windows 实机验证**。

## 四、Dev Container 开发环境（VS Code / Codespaces）

仓库内置 `.devcontainer/`，新成员无需在本机安装 Java、Node、PostgreSQL，打开即可开发。

- `devcontainer.json`：用 `dockerComposeFile` 起 `dev` 服务，工作目录 `/workspaces/asset-manager`；features 安装 Java 17（含 Maven）与 Node 20；转发 8000 / 8080 / 5432；容器创建后执行 `post-create.sh`，每次启动执行 `start-dev.sh` 自动拉起前后端。
- `docker-compose.yml`：`dev` 容器（`mcr.microsoft.com/devcontainers/base:ubuntu`）挂载仓库，注入 `DB_URL=jdbc:postgresql://db:5432/asset_manager`、`DB_USERNAME` / `DB_PASSWORD = asset_manager`、`SERVER_PORT=8080`，等 `db` 健康后启动；`db` 为 `postgres:15`，健康检查用 `pg_isready`，数据落在 `postgres-data` 卷；`frontend/node_modules` 与 `backend/target` 各用一个命名卷隔离（`frontend-node-modules`、`backend-target`）。
- `post-create.sh`：进入 `frontend` 执行 `npm install`，失败即退出；不安装 Node / Java 本身（由 features 提供）。
- `start-dev.sh` / `stop-dev.sh`：容器启动后自动拉起 / 停止后端与前端，日志与 PID 在 `/tmp/asset-manager/`。

使用方式：

1. **VS Code**：安装 Dev Containers 扩展 → 打开仓库 → 命令面板执行 `Dev Containers: Reopen in Container`，首次构建完成后自动安装前端依赖。
2. **GitHub Codespaces**：仓库页 `Code` → `Codespaces` → `Create codespace on main`。

> 已存在的容器需要拉取本次改动后执行一次 **Dev Containers: Rebuild Container**（Codespaces 用 `Codespaces: Rebuild Container`），新增的两个命名卷才会生效。

**两个命名卷的作用**

- `frontend-node-modules`：挂到 `frontend/node_modules`。容器里 `npm install` 的产物留在卷内，不会写进宿主机工作区；宿主机（可能是 Windows/macOS）已有的 `node_modules` 也不会被带进容器。
- `backend-target`：挂到 `backend/target`。Maven 构建产物同理隔离，避免宿主机与容器的 class/jar 互相干扰。
- 两者都设置 `volume.nocopy: true`，首次创建空卷时不会把工作区已有内容复制进卷。
- 空卷默认可能归 root 所有，`post-create.sh` 会在 `npm install` 之前用 `sudo mkdir -p` 建好这两个目录并 `chown` 给容器用户（已是 root 时跳过），因此首次重建无需手动改权限。

**只重置这两个依赖卷**（不要动 `postgres-data`，删除它会清空数据库）：

```bash
# 1. 停止并删除 dev 容器（不会删卷）
docker compose -f .devcontainer/docker-compose.yml rm -sf dev

# 2. 只删两个依赖卷，保留 postgres-data
docker volume rm $(docker volume ls -q --filter name=frontend-node-modules) $(docker volume ls -q --filter name=backend-target)

# 3. 重新 Reopen / Rebuild Container：post-create.sh 会重新 npm install，backend/target 在首次 Maven 构建时自动重建
```

> 只有需要连数据库一起清空时才用 `docker compose -f .devcontainer/docker-compose.yml down -v`，它会同时删除 `postgres-data`。

容器内启动：

容器启动后 `postStartCommand` 会自动执行 `.devcontainer/start-dev.sh` 拉起前后端，一般无需手动启动；下面的命令仅在需要手动接管时使用。

```bash
# 后端：数据库已由 db 服务提供，环境变量已注入
cd backend && mvn spring-boot:run

# 前端：监听 0.0.0.0 以便端口转发
cd frontend && npm run dev -- --host 0.0.0.0
```

**自动启动与热更新**

- 每次容器启动（`postStartCommand`）都会执行 `start-dev.sh`：后端 `mvn spring-boot:run`（8080）、前端 `npm run dev -- --host 0.0.0.0`（8000）在后台拉起，脚本立即返回，就绪等待在后台完成，不阻塞容器启动。
- 数据库由 compose 的 `db` 服务负责，`dev` 已 `depends_on: db: service_healthy`，脚本不再单独判断 `pg_isready`。
- 已在运行则跳过：先用 `http://127.0.0.1:8080/actuator/health` 与 `http://127.0.0.1:8000/` 判断，其次检查 PID 文件，端口被其他进程占用时只记录提示、不重复启动。
- 日志与 PID 都在 `/tmp/asset-manager/`：`backend.log`、`frontend.log`、`status.log`（启动与就绪状态）、`backend.pid`、`frontend.pid`。
- 停止 / 重启：`bash .devcontainer/stop-dev.sh` 停止两个进程；`bash .devcontainer/start-dev.sh` 重新拉起（或重建容器）。
- 后端热更新：改了 Java 后由 Java 扩展自动编译到 `target/classes`（`java.autobuild.enabled: true`），`spring-boot-devtools` 监听到 classpath 变化后自动重启，无需手动 `mvn`。
- 健康检查：容器本身就是开发环境，compose 已设置 `APP_HEALTH_DETAILED: "true"` 与 `APP_ENV_NAME: 开发环境`，访问 `/api/health` 返回数据库、JVM、运行时长等中文详情，`profileText` 直接显示「开发环境」，不再依赖 Spring dev profile；`backend/start.cmd` 仍在本地手动启用 dev profile。生产未设置这两个变量，默认 `false`，只返回精简的 `status` / `service` / `serverTime`。
- 前端热更新：Vite HMR 直接生效；`server.watch` 已开 `usePolling: true`（`interval: 300`），Windows 挂载到容器时也能监听到文件变化；端口固定 8000（`strictPort`）。
- 首次启动时 Maven 需要下载依赖（可能数分钟），期间 `status.log` 会显示后端仍在等待；后续启动会快很多。

> 说明：当前开发环境没有 Docker / Java / PostgreSQL，**未实机启动容器**，仅校验了 `devcontainer.json` 的 JSON 语法、`docker-compose.yml` 的 YAML 语法与 `.devcontainer/*.sh` 的 shell 语法。

## 五、容器启动（一键）

```bash
cd deploy
cp .env.example .env        # 修改密码、端口
docker compose up -d --build
```

访问 `http://localhost:8080`（`NGINX_PORT`）。启动顺序：`postgres` 健康（`pg_isready`）→ `backend` 启动并执行 Flyway，`/actuator/health` 健康 → `nginx` 对外提供页面并反代 `/api`。

常用：

```bash
docker compose ps
docker compose logs -f backend
docker compose down          # 保留数据卷
```

## 六、配置项

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `SERVER_PORT` | 8080 | 后端端口 |
| `DB_URL` / `DB_USERNAME` / `DB_PASSWORD` | localhost:5432/asset_manager，asset/asset | 数据库连接 |
| `FLYWAY_ENABLED` | true | 迁移开关 |
| `APP_AUTH_ENABLED` | false | 是否要求登录 |
| `APP_AUTH_USERNAME` / `APP_AUTH_PASSWORD` | admin / 空 | 单用户账号密码（开启鉴权时密码必填） |
| `APP_CORS_ALLOWED_ORIGINS` | localhost:8000 | 允许跨域来源 |
| `APP_VERSION` | 0.1.0 | `/api/system/info` 展示 |
| `APP_HEALTH_DETAILED` | false | `/api/health` 是否返回详情（容器里为 true） |
| `APP_ENV_NAME` | 空 | 健康详情里的环境名称（如「开发环境」），为空时按 profile 判断 |
| `VITE_API_BASE_URL` | /api | 前端 API 基础地址（构建期） |
| `VITE_DEV_PROXY_TARGET` | http://localhost:8080 | 本地开发代理目标 |

## 七、核心规则实现情况

**对账公式（3.2）**：区间 `I(i) = (t(i), t(i+1)]`；`Expected = B(i) + In - Out`；`Gap = B(i+1) - Expected`。
引擎为纯函数 [ReconciliationEngine.java](file:///workspace/backend/src/main/java/com/assetmanager/recon/ReconciliationEngine.java)，任何快照 / 流水变化后在同一事务内重算该账户全部区间，`(account_id, start_snapshot_id, end_snapshot_id)` 幂等 upsert，消失的区间置为 `ARCHIVED`。

已实现并自测的关键行为：

| 规则 | 实现 |
| --- | --- |
| 负债账户负数余额（R-09） | 录入欠款正数，服务端转负存储，界面按“欠款”展示；净资产 = 资产 − 负债 |
| 同日多快照、以最新为余额（Q-15、INV-01） | 唯一约束 `(account_id, snapshot_at)`；同刻重复录入需 `overwrite=true`，并通过 `audit_logs` 留痕 |
| 修改历史快照重算相邻区间（AC-05） | 改动后整账户重算，区间差额变化时原归因转为已归档（3.7 状态机） |
| 删除中间快照合并区间（AC-07） | 唯一索引保证不会出现重复区间，旧区间归档 |
| 流水必须落在区间内（AC-10） | 早于首个快照返回 `40011`；时刻晚于当前返回 `40004` |
| 金额两位小数（AC-12） | 服务端校验 `scale ≤ 2`，输出统一 `0.00` 字符串 |
| 区间金额不可修改（R-06） | 没有修改区间金额的接口，只能补流水或改快照 |
| 归因只改标签（AC-03、R-06） | 归因写入 `gap_attributions`，不触碰快照与流水；金额合计不得超过差额（`40020`） |
| 归因方向一致（R-06） | 差额为负只能选出项分类，为正只能选进项分类 |
| 同一区间重复归因同分类合并 | 服务端合并到同一条记录 |
| 转账同日成对（R-44、AC-09） | 一条接口生成两条流水（同 `transfer_group_id`），删除时整组删除，两账户同时重算 |
| 待归因默认分类 | 时间轴差额条目在未归类时显示“默认杂项支出 / 其他收入” |
| 分期期数与金额（R-61） | 2~60 期；手续费均摊或计入首期；舍入差由末期吸收，各期合计 = 总额 + 手续费 |
| 扣款日顺延（R-62） | `dueDay = 29~31` 遇小月取月末 |
| 实际还款日入账（R-67） | 确认扣款时按实际还款日生成 OUT 流水（分类“还款与手续费”），并重算区间 |
| 余额充足性（4.4.1） | `余额 + 未来收入(≤t) − 待扣(≤t)`，判定 充足 / 临界 / 不足 |
| 工资计划起始月份 | 从起始月份起按工资日自动生成期次，至少覆盖未来 12 个月，可「再往后 12 个月」滚动；起始月份之前不生成期次 |
| 历史收入录入 | 不走补录入口，统一「记一笔收入」+ 分类「工资收入」，按实际日期入账并参与对账 |
| 到期确认（Q-16） | 只能在工资日当天及之后确认；金额可改（如 2800→2900），到账日可提前（如 28 日→27 日）但不能晚于今天；未到期返回 `40037` |
| 单笔非工资收入 | 过去/今天录入直接生成 IN 流水；未来只记预计到账日，时间轴显示「到期后可确认」，到期后可改金额与日期再确认 |
| 时间轴窗口与粒度（4.1） | 近 7/30/90 天、本年；按日 / 按月 / 按年聚合；过去倒序、未来正序，同日按 快照→进项→出项→转账→差额→分期→计划 排序 |
| 透支推演（4.8） | 逐日推演未来 90 天，标出首次为负的日期与最大缺口；**负债账户不参与透支判定**（负数余额是常态） |
| 账户归档 | 归档后不可录入，可恢复；有数据的账户不可删除（`40030`），至少保留一条快照（`40032`） |

## 八、接口一览（`/api/v1`）

| 分组 | 接口 |
| --- | --- |
| 账户 | `GET/POST /accounts`、`GET/PATCH/DELETE /accounts/{id}`、`POST /accounts/{id}:archive`、`POST /accounts/{id}:restore`、`GET /accounts/summary`、`PUT /accounts/order` |
| 快照 | `GET/POST /accounts/{id}/snapshots`、`POST /accounts/{id}/snapshots:preview`、`PATCH/DELETE /snapshots/{id}` |
| 流水 | `GET/POST /transactions`、`PATCH/DELETE /transactions/{id}`、`POST /transfers`、`DELETE /transfers/{groupId}`、`GET /categories` |
| 对账 | `GET /accounts/{id}/reconciliations`、`GET /reconciliations/{id}`、`POST /reconciliations/{id}/attributions`、`DELETE /attributions/{id}`、`POST /reconciliations/{id}:ignore`、`POST /reconciliations/{id}:restore`、`POST /reconciliations:rebuild` |
| 时间轴 | `GET /timeline`、`GET /timeline/pending-gaps` |
| 分期 | `GET/POST /installments`、`GET/PATCH/DELETE /installments/{id}`、`GET /installments/upcoming`、`POST /installments/{id}:settle`、`POST /installment-periods/{id}:pay`、`POST /installment-periods/{id}:skip` |
| 收入计划 | `GET/POST /income-plans`、`GET/PATCH/DELETE /income-plans/{id}`、`GET /income-plans/summary`、`POST /income-plans/{id}:extend`、`POST /income-plan-periods/{id}:confirm` |
| 单笔收入 | `GET/POST /income-records`、`POST /income-records/{id}:confirm`、`DELETE /income-records/{id}` |
| 总览 | `GET /dashboard/overview`、`GET /dashboard/projection` |
| 登录态 | `GET /auth/session` |

响应统一为 `{ code, message, data, requestId }`；`code = 0` 表示成功，错误码沿用设计书 8.4（如 `40010` 同刻快照、`40011` 无余额锚点、`40020` 归因超额、`40901` 版本冲突）。

## 九、构建与验证

```bash
cd backend  && mvn test                     # 20 个用例通过（含收入新规则 5 例）
cd backend  && mvn -DskipTests package      # target/asset-manager-backend-0.1.0-SNAPSHOT.jar
cd frontend && npm install && npm run build # tsc --noEmit + vite build 通过
```

后端测试覆盖：

- `ReconciliationEngineTest`（8 例）：AC-02 用户示例、AC-05 改期初、AC-06 插入中间快照、AC-07 删除合并、区间左右边界、单快照无区间、充足性判定、200 组随机数据的 INV-02（期初 + 进 − 出 + 差额 = 期末）。
- `InstallmentRulesTest`（5 例）：手续费均摊 / 计入首期、除不尽舍入差、31 号与 30 号遇 2 月顺延。
- `IncomeRulesTest`（5 例）：工资日生成（28 日 / 31 日顺延月末）、起始月份之后至少覆盖未来 12 个月、起始月份在未来时的覆盖范围。
- `HealthControllerTest`（2 例）。

接口级自测（本地 PostgreSQL 15 实际启动，脚本见 `/tmp/smoke.py`，不随包交付）通过 14 组场景：建户→快照+流水（gap = −1800）→净资产→全额归因→补流水吃掉差额（gap = −1500）→负债账户（负数存储、净资产 4,000）→同日转账（gap 收敛到 −500）→早于首快照拦截（400）→三位小数拦截（400）→分期 12 期（510/期）+ 确认扣款→收入计划改实际到账（2,900 / 12-13）→时间轴（含 GAP/INSTALLMENT_DUE/INCOME_PLANNED）→推演→归档/恢复。

前端页面在浏览器中实测通过：总览、时间轴、账户列表、账户详情（区间对账 / 余额记录 / 流水）、分期、收入计划、登录页。
收入新规则另做了浏览器操作验证：历史收入走「记一笔收入 + 工资收入」、起始月份 2026-11 自动生成 14 期覆盖到 2027-12、到期把 2800 改为 2900 且到账日提前到 11-14、未来单笔收入只登记预计到账并显示「到期后可确认」。

**未验证项**：Docker 镜像构建与 `docker compose up`（交付环境无 Docker）。compose 文件已做结构校验，首次部署请关注镜像拉取与健康检查日志。

## 十、与设计书的差异（有意简化）

1. **单用户，未建 `users` 表**：设计书 7.x 的 `user_id` 由单用户部署隐含，相关唯一索引按全局唯一处理。
2. **快照覆盖不留历史行**：设计书 7.3 同时要求 `(account_id, snapshot_at)` 唯一和 `is_current/replaced_by_id` 历史，二者冲突；本轮采用唯一约束 + 覆盖写 + `audit_logs` 留痕。
3. **幂等键（Idempotency-Key）未实现**：靠前端按钮禁用 + 服务端唯一约束兜底。
4. **转账流水不挂分类**：两条流水 `source = TRANSFER`、分类为空，界面显示“转账”；设计书允许转账分类可空。
5. **收入计划可指定进项分类**（默认「工资收入」），确认到账生成的流水 `source = INCOME`；单笔收入默认「其他收入」。
6. **工资计划不提供历史补录入口**：起始月份之前的收入统一用「记一笔收入」录入；预置分类「工资」已改名为「工资收入」（V5 迁移）。
7. **区间重算按账户全量**：设计要求“只重算受影响区间”，全量重算结果一致且实现更简单（单账户快照量级很小）。
8. 分类维护、设置、提醒、导入导出、V1.2/V2 内容未开始。
