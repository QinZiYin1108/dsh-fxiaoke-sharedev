# 纷享销客 ShareDev 插件（DeepSeek Harness）

让 AI 代理直接读写**纷享销客 PaaS** 配置：对象、字段、布局、规则、选项集、全局变量、按钮，APL 自定义函数/类（Groovy），以及审批流 / BPM / 阶段推进器 / OneFlow 等工作流的定义与运行时实例。

底层调用纷享销客官方 **ShareDev CLI**（`@share-crm/sharedev-cli`），本仓库把它封装成一个 DeepSeek Harness（DSH）插件：多客户项目（多租户）、侧边栏管理页、一键设备授权登录、写操作 fail-closed 拦截。

> 适合：用 DSH 做纷享销客二次开发 / 实施交付的同学。
> 前提：你有一个纷享销客企业（知道企业 EA），并且该企业开通了开放平台 ShareDev 权限。

---

## 功能

| 能力 | 说明 |
| --- | --- |
| 对象与字段 | 业务/系统对象、字段、布局、场景、布局规则、校验规则、映射规则、选项集、全局变量、按钮 |
| APL 代码 | PaaS 自定义 APL 函数/类（Groovy）：`pull` / `push` / `compile` / `analyze` / `create` |
| 工作流 | 审批流、BPM、阶段推进器、OneFlow 的定义，以及运行时实例查询与操作 |
| 多租户 | 每个客户项目 = 独立 ShareDev 工作区 + 独立登录会话，互不干扰 |
| 图形界面 | DSH 侧边栏「纷享销客」页：增删改客户项目、一键授权登录、查看登录态 |
| 安全闸门 | 任何远端写操作（push/deploy/create/update/delete/…）必须显式 `confirm: true` 才会执行 |

## 提供的 5 个工具

| 工具 | 作用 |
| --- | --- |
| `fxiaoke_tenant_list` | 列出已配置的客户项目。 |
| `fxiaoke_tenant_add` | 添加/更新客户项目（名称 + 企业 EA + SaaS 域名 + 工作区）。 |
| `fxiaoke_sharedev` | 在指定工作区运行任意 ShareDev CLI 命令；`["auth","login"]` 走设备授权。 |
| `fxiaoke_auth_status` | 查登录状态 + 是否有等待授权的设备登录。 |
| `fxiaoke_selfcheck` | 自检本机 `/api/fxiaoke/*` 链路是否通（页面保存异常时先跑这个）。 |

---

## 安装

### 1. 前置条件

- **DeepSeek Harness**（桌面版或 CLI 版）已安装并能正常使用。
- **Node.js ≥ 22**（DSH 自带的 Node 也可以）。
- 能访问 npm 官方源（用来装 `@share-crm/sharedev-cli`）。

### 2. 拉取并安装依赖

```bash
git clone https://github.com/QinZiYin1108/dsh-fxiaoke-sharedev.git
cd dsh-fxiaoke-sharedev
npm install          # 安装 @share-crm/sharedev-cli（约 160 MB）
```

`fxiaoke-sharedev/` 是插件 bundle 本体，它通过 `peerDependencies` 复用 DSH 提供的 `@deepseek-ai/dsh-tools`，通过本仓库根目录的 `node_modules` 解析 `@share-crm/sharedev-cli`，所以**必须在仓库根目录执行 `npm install`**。

### 3. 安装插件

在 DSH 里让 AI 代理安装（推荐）：

```
plugin_manager install_bundle，target = <仓库绝对路径>/fxiaoke-sharedev
```

或者用图形界面的「插件管理」页面，选择本地 bundle 目录 `fxiaoke-sharedev/`。

安装后侧边栏会出现「纷享销客」入口；插件以符号链接方式安装，改代码即时生效。

---

## 快速开始

### 第 1 步：准备一个客户工作区

每个客户一个空目录，初始化一次：

```bash
mkdir D:\crm\my-customer
cd D:\crm\my-customer
sharedev init -e <企业EA> -d https://www.fxiaoke.com
```

- `-e` 企业 EA（纷享销客企业标识），`-d` 该企业的公网 SaaS 域名。
- 交互式初始化会问登录方式；想跳过交互可以加 `-c <开发者证书token>`（证书登录）或 `-y`（配合 `-c` 非交互）。
- 初始化完成后工作区里会出现 `.sharedev/settings.json`——插件就是靠它认工作区的。

> 也可以不做这一步，让插件把工作区放到默认目录（`~/.dsh/fxiaoke-sharedev/workspaces/<项目名>`），但**仍需在该目录里手工跑一次 `sharedev init`**，否则 CLI 不知道自己属于哪个企业。

### 第 2 步：登记客户项目

对 AI 说：把 `D:\crm\my-customer` 加为纷享销客客户项目「我的客户」，EA 是 xxx。

等价的工具调用：

```json
{ "name": "我的客户", "ea": "<企业EA>", "domain": "https://www.fxiaoke.com", "workspace": "D:\\crm\\my-customer" }
```

（`fxiaoke_tenant_add`，或在侧边栏「纷享销客」页手填。）

### 第 3 步：授权登录（设备授权，不需要证书）

对 AI 说：帮我登录纷享销客客户项目「我的客户」。

插件会立刻返回一个浏览器链接和 8 位设备验证码：

```
请在浏览器打开：https://open.fxiaoke.com/cli/device/xxxx
设备验证码：ABCD-EFGH
```

打开链接、确认授权后，会话写入 `<工作区>/.sharedev/session.json`，之后所有命令自动带登录态（token 到期由 CLI 用 refreshToken 续期）。

### 第 4 步：开始用

```
「列出纷享销客对象」        → fxiaoke_sharedev { args: ["object-dev","object","list"] }
「拉取 APL 代码」          → fxiaoke_sharedev { args: ["apl","pull"] }
「看看审批流定义」          → fxiaoke_sharedev { args: ["approval-dev","def","list"] }
```

写操作需要你明确点头，代理才会带 `confirm: true`：

```
「把这条字段推到线上」→ 代理先说明要改什么 → 你确认 → 才执行 push
```

---

## 安全模型（fail-closed）

- **每个客户 = 独立租户**：独立工作区、独立 `.sharedev` 会话，不会串号。
- **写操作默认拒绝**：`push` / `deploy` / `create` / `update` / `delete` / `enable` / `publish` / `reset` 等任何远端变更，必须显式传 `confirm: true`；未识别的命令一律按写操作处理。
- **命令分类只看命令路径**：`--bind AccountObj` 这类选项值不会被误判成命令。
- **凭据不落仓库**：会话写在各自工作区 `.sharedev/session.json`（权限 600），已在 `.gitignore` 中排除。

## 数据存放位置

| 内容 | 路径 |
| --- | --- |
| 客户项目清单 | `~/.dsh/fxiaoke-sharedev/tenants.json` |
| 插件启动/注册诊断日志 | `~/.dsh/fxiaoke-sharedev/boot.log` |
| 未指定工作区的默认目录 | `~/.dsh/fxiaoke-sharedev/workspaces/<项目名>` |
| 登录会话 | `<工作区>/.sharedev/session.json` |
| 本机 HTTP 路由 | `GET/POST /api/fxiaoke/tenants`、`POST /api/fxiaoke/login`、`GET /api/fxiaoke/login-status` |

## 目录结构

```
dsh-fxiaoke-sharedev/
├── fxiaoke-sharedev/          # DSH 插件 bundle（@local/fxiaoke-sharedev）
│   ├── index.js               # Host 半：5 个工具 + CLI 封装 + 设备授权 + /api 路由
│   ├── client.js              # 浏览器半：侧边栏「纷享销客」管理页
│   ├── package.json           # manifest（peerDeps: @deepseek-ai/dsh-tools）
│   ├── cordis.patch.yml       # 插入点声明
│   ├── locale/{en,zh}.json    # 展示元数据
│   ├── icon.svg               # 插件图标
│   └── docs/DETAIL.md         # 插件详情页
├── scripts/verify-tools.mjs   # 工具 schema 回归校验
├── package.json               # 工作区依赖（@share-crm/sharedev-cli）
└── README.md
```

---

## 排错

**页面保存报 404 / 405** → 跑一次 `fxiaoke_selfcheck`，它会打印路由注册状态、boot.log 和真实 HTTP 状态码。

**登录时卡住** → 上次 CLI 崩溃可能残留 `~/.sharecrm-cli/session.lock`；插件在发起登录前会按 pid 存活情况自动清理，若仍卡住请手工删掉该文件。

**「未找到 @share-crm/sharedev-cli」** → 没在仓库根目录 `npm install`，或 bundle 是拷贝安装而不是链接安装导致解析不到上层 `node_modules`。

**工具调用报 `profile reload requires the root Include entry`** → 不要用 `configEditor` 写插件配置（本插件已改用独立 JSON 文件，这条只在你改代码时可能踩到）。

## 开发与回归校验

```bash
# 语法检查
node --check fxiaoke-sharedev/index.js
node --check fxiaoke-sharedev/client.js

# 工具 schema 校验（需要指向本机 DSH 里的 @deepseek-ai/dsh-tools）
$env:DSH_TOOLS_URL="file:///D:/DeepSeek%20Harness/resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-tools/lib/index.js"
ELECTRON_RUN_AS_NODE=1 "<DSH 自带的 node>" scripts/verify-tools.mjs
```

> 在 Windows PowerShell 里改含中文的源码请用编辑器或 `[System.IO.File]::ReadAllText/WriteAllText`，
> `Get-Content -Raw` + `Set-Content` 往返会把 UTF-8 写成乱码。

## 许可

[MIT](LICENSE)。ShareDev CLI 本身归纷享销客所有，使用需遵守其开放平台条款。
