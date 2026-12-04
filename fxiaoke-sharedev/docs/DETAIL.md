# 纷享销客 ShareDev 插件

让 AI 代理通过纷享销客官方 **ShareDev CLI** 查看、新建、编辑指定客户项目的 PaaS 配置。

## 能力范围

- **对象/字段/布局/规则**（`object-dev`）：业务对象与系统对象、字段、布局、场景、布局规则、校验规则、映射规则、选项集、全局变量、按钮。
- **APL 代码**（`apl`）：PaaS 自定义 APL 函数/类（Groovy），支持 pull/push/compile/analyze/create/debug。
- **工作流定义**（`approval-dev`/`bpm-dev`/`stage-dev`/`flow-dev`/`workflow-dev`）：审批流、BPM、阶段推进器、OneFlow 等流程定义，以及运行时实例操作（`approval`/`bpm`/`stage`/`flow`）。

## 提供的工具

| 工具 | 作用 |
| --- | --- |
| `fxiaoke_tenant_list` | 列出已配置的客户项目（多租户），并标注「使用中 / 已停止使用」。 |
| `fxiaoke_tenant_add` | 添加/更新一个客户项目（名称 + 环境标签 + 企业 EA + SaaS 域名 + ShareDev 工作区）；`enabled: false` 即停止使用。 |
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

## 侧边栏页面

侧边栏入口「纷享销客」打开的是客户项目清单页：

- 列表只读展示，每张卡片给出 EA、域名、工作区、解析出的工程目录与登录状态；**所有操作都收在卡片右上角的「⋯」下拉里**（编辑 / 授权登录 / 立即续期 / 停止使用·恢复使用 / 删除）。点卡片外或按 Esc 收起，下方空间不够时菜单自动翻到按钮上方，不会被面板滚动区裁切。
- 新建与编辑都走**弹层表单**：右上角「＋ 新建客户项目」或卡片上的「编辑」打开同一个对话框，`Esc` / 点遮罩 / 右上角 × 均可关闭，点「保存」才写入。
- 表单内校验：必填项缺失、重名（新建或改名撞到已有客户）都会就地提示，弹层不关闭。
- 删除在下拉里也是两步：「删除」→ 菜单就地变成「确认删除？ / 取消删除」，再点一次才真正移除。
- 页面根节点自带滚动区（`overflow-y: auto`），客户数量变多时列表在面板内滚动，不会被裁掉。

> 数据目录默认 `~/.dsh/fxiaoke-sharedev`（`tenants.json` + `boot.log`）。要在隔离实例里测试而不碰真实数据，给宿主进程设环境变量 `FXIAOKE_DATA_DIR=<临时目录>` 即可。

> 客户端模块 id 必须等于包名（去掉 `@scope/` 前缀）：本包名 `dsh-fxiaoke-sharedev`，故 `client.js` 里 `__ModuleLoader__.load({ id: 'dsh-fxiaoke-sharedev' })`。改名包名时必须同步改这个 id，否则宿主不会激活该客户端模块（侧边栏入口不出现）。

## 停止使用 / 恢复使用

- 客户项目带 `enabled` 状态。点「停止使用」后：**配置、工作区工程与登录会话全部保留**，但
  - AI 的 `fxiaoke_sharedev` 调用会被拒绝（提示先在侧边栏恢复），
  - 令牌保活巡检跳过它（不再自动续期），
  - 侧边栏卡片变灰并标注「已停止使用」，只保留「恢复使用 / 编辑 / 删除」。
- 编辑表单或 `fxiaoke_tenant_add` 不带 `enabled` 时**沿用原状态**，改域名不会把停用的客户悄悄重新启用。
- 「停止使用」与「删除」的区别：删除只移除清单条目，不会删磁盘上的 ShareDev 工程；停止使用则连清单都保留，随时一键恢复。

## 环境标签（正式 / 沙盒）

同一客户的正式与沙盒是两个独立租户（两个企业 EA、两套登录会话），但常放在同一个工作区目录下。列表里它们的名字往往只差一个后缀，靠记名字容易错。

- 给每个客户项目填一个「环境」标签，例如 `正式`、`沙盒`、`UAT`。
- 之后对 AI 说「查沙盒」「看正式环境的审批流」，`fxiaoke_sharedev` 的 `tenant` 参数直接传 `沙盒` / `正式` 即可命中，不必背项目名。
- 匹配优先级：项目名精确 > 环境标签精确 > 名称/标签包含。例如客户 A 两条分别叫「示例客户」和「示例客户-沙盒」，`tenant="示例客户"` 会精确命中前者，不会误配到沙盒那条（精确名优先）。
- 同一标签命中多条时会报错并列出候选，要求用完整名称或把标签区分开。
- **配置了多个客户项目时不再「默认第一个」**：不传 `tenant` 直接报错列出全部候选，避免正式/沙盒混在一起时查错环境。只配了一个客户时依旧可以省略。

## 一个工作区放多个客户

- ShareDev 只认「当前目录或上层目录」里的 `.sharedev/`，而会话是**单文件** `.sharedev/session.json`，所以**同一个目录只能有一个登录会话**。
- 因此插件按 EA 分目录：`<工作区>/<企业EA>/.sharedev/{settings.json,session.json}`。两个客户共用同一个工作区目录时，
  各自落在自己的 EA 子目录里，会话互不覆盖，可以同时登录、同时被 AI 使用。
- 所以准确的说法是：**「工作区」字段可以填同一个目录，真正不能相同的是每个客户的「工程目录」**（即那个含 `.sharedev/` 的目录）。
- 解析规则：`<工作区>/.sharedev` 存在 → 直接用工作区本身；否则用 `<工作区>/<EA>`（给了 EA 就只认这个目录，不存在则让 `sharedev init` 在其中新建，绝不退回到「工作区下唯一那个工程」，以免把还没初始化的正式环境错配到沙盒工程上）；只有未填 EA 时才退化为「工作区下唯一含 `.sharedev` 的子目录」。
- 例外：如果直接在工作区根目录跑过 `sharedev init`（根上已有 `.sharedev/`），所有客户都会落到根目录 → 冲突。
  插件会把这种情况标出来并拦下：侧边栏卡片显示「工程目录：…」红字提示"与「X」解析到同一个工程目录"，
  `fxiaoke_sharedev` / 授权登录 / 续期 都会报错要求先分开（换个工作区，或删掉根上的 `.sharedev` 让插件按 EA 分目录）。
- 注意 `~/.sharecrm-cli` 是 CLI 的全局身份（cliId/锁文件），属于机器级而非租户级；租户凭证与令牌都以工作区会话为准。
## 数据存放

- 客户项目清单：`~/.dsh/fxiaoke-sharedev/tenants.json`（未填工作区时自动分配到该目录下的 `workspaces/<项目名>`）。
- 页面通过本机路由读写：`GET/POST /api/fxiaoke/tenants`、`POST /api/fxiaoke/tenant-toggle`、`POST /api/fxiaoke/login`、`GET /api/fxiaoke/login-status`、`POST /api/fxiaoke/refresh`（由插件的 `connection.fetch` 注册）。
- 不走 profile 的 `cordis.patch.yml`：当前 Desktop 运行时重建 profile patch 会失败（`profile reload requires the root Include entry`），因此插件的配置写入一律改走独立文件。

## 安全约定

- 每个客户 = 独立租户（独立工作区 + 独立 `.sharedev` 会话）。
- 写操作（`push` / `deploy` / `create` / `update` / `delete` / `enable` / `publish` / `reset` 等任何远端变更）**必须显式传 `confirm: true`**，且只能在用户明确授权该具体变更后设置。
- 未识别的命令一律按写操作处理（fail-closed）；命令分类只看第一个选项之前的命令路径，`--bind AccountObj` 这类选项值不会被误判。

## 前置条件

1. 目标机安装 Node.js ≥ 22（或使用 DSH 内置 Node）。
2. 每个客户项目目录先 `sharedev init -e <EA> -d <https 域名> --yes` 生成工程骨架，再授权登录。
