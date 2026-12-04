# 纷享销客 ShareDev 插件

让 AI 代理通过纷享销客官方 **ShareDev CLI** 查看、新建、编辑指定客户项目的 PaaS 配置。

## 能力范围

- **对象/字段/布局/规则**（`object-dev`）：业务对象与系统对象、字段、布局、场景、布局规则、校验规则、映射规则、选项集、全局变量、按钮。
- **APL 代码**（`apl`）：PaaS 自定义 APL 函数/类（Groovy），支持 pull/push/compile/analyze/create/debug。
- **工作流定义**（`approval-dev`/`bpm-dev`/`stage-dev`/`flow-dev`/`workflow-dev`）：审批流、BPM、阶段推进器、OneFlow 等流程定义，以及运行时实例操作（`approval`/`bpm`/`stage`/`flow`）。

## 提供的工具

| 工具 | 作用 |
| --- | --- |
| `fxiaoke_tenant_list` | 列出已配置的客户项目（多租户）。 |
| `fxiaoke_tenant_add` | 添加/更新一个客户项目（名称 + 企业 EA + SaaS 域名 + ShareDev 工作区）。 |
| `fxiaoke_sharedev` | 在指定客户项目工作区运行任意 ShareDev CLI 命令。 |
| `fxiaoke_auth_status` | 查看 ShareDev 登录状态（`sharedev auth status` 输出 + 本插件进行中的设备授权）。 |
| `fxiaoke_selfcheck` | 自检：本机 `/api/fxiaoke/*` 路由是否注册、页面读写链路是否通。 |

侧边栏「纷享销客」页可直接手填客户项目（名称 / 企业 EA / SaaS 域名 / 工作区）、一键**授权登录**，与工具共用同一份数据。

## 登录（设备授权）

`sharedev auth login` 是交互式命令，在无 TTY 环境会直接 abort；因此插件**不 spawn 它**，而是进程内调用
`@share-crm/sharecrm-cli` 的 `deviceFlow`：

1. `requestDeviceCode` 拿设备码与授权链接，立刻返回给用户；
2. 后台 `pollDeviceAuthorization` 轮询，用户点「Authorize」后拿到会话；
3. 会话写入 `<ShareDev 工作区>/.sharedev/session.json`（`accessToken` / `refreshToken` / `tokenExpireAt` 等），
   之后所有 `sharedev` 命令都以该工作区身份访问开放平台，token 由 CLI 自动续期。

入口有三处：侧边栏页「授权登录」按钮、工具 `fxiaoke_sharedev ["auth","login"]`（返回链接+设备码）。
若上次 CLI 崩溃残留 `~/.sharecrm-cli/session.lock`，登录前会按 pid 存活情况自动清理。

## 令牌有效期与自动续期

- `accessToken` 只有 **2 小时**（服务端固定 `expiresIn=7200`，不能申请更长的）。
- 真正长期有效的是 `refreshToken`：续期时不轮换（服务端不回发新 refreshToken，旧值继续可用），
  所以「过期」不等于要重新登录。
- 续期有两条路，都已内建：
  1. **CLI 按需续期**：`sharedev` 每个请求前判断 `tokenExpireAt`，过期就用 refreshToken 换新令牌并回写
     `<工作区>/.sharedev/session.json`。
  2. **插件保活**：插件启动后每 20 分钟巡检一次，任何会话剩余不足 30 分钟就主动续期（提前挡在过期之前），
     页面也可手动点「立即续期」（`POST /api/fxiaoke/refresh`）。
- 只有 refreshToken 本身失效（服务端回收/超期）才需要重新走一次「授权登录」。
- 需要完全不依赖个人登录时，可用**企业自建应用证书**：`sharedev init --yes -e <EA> -d <域名> -c <证书>`（或 `sharedev config -c`），
  走 `loginMethod: certificate` 通道；代价是 operation-center 的 `*-new` 命令只在设备登录（web）模式下启用。

## 数据存放

- 客户项目清单：`~/.dsh/fxiaoke-sharedev/tenants.json`（未填工作区时自动分配到该目录下的 `workspaces/<项目名>`）。
- 页面通过本机路由读写：`GET/POST /api/fxiaoke/tenants`、`POST /api/fxiaoke/login`、`GET /api/fxiaoke/login-status`、`POST /api/fxiaoke/refresh`（由插件的 `connection.fetch` 注册）。
- 不走 profile 的 `cordis.patch.yml`：当前 Desktop 运行时重建 profile patch 会失败（`profile reload requires the root Include entry`），因此插件的配置写入一律改走独立文件。

## 安全约定

- 每个客户 = 独立租户（独立工作区 + 独立 `.sharedev` 会话）。
- 写操作（`push` / `deploy` / `create` / `update` / `delete` / `enable` / `publish` / `reset` 等任何远端变更）**必须显式传 `confirm: true`**，且只能在用户明确授权该具体变更后设置。
- 未识别的命令一律按写操作处理（fail-closed）；命令分类只看第一个选项之前的命令路径，`--bind AccountObj` 这类选项值不会被误判。

## 前置条件

1. 目标机安装 Node.js ≥ 22（或使用 DSH 内置 Node）。
2. 每个客户项目目录先 `sharedev init -e <EA> -d <https 域名> --yes` 生成工程骨架，再授权登录。
