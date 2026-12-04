# dsh-fxiaoke-sharedev

[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（DSH）的纷享销客 ShareDev 插件。装上之后，AI 代理可以直接在你的纷享销客租户里「干活」：读对象和字段、改布局和校验规则、写 APL 代码、翻审批流和 OneFlow 定义，而不是只给你贴一段代码让你手动粘贴。

支持多客户 / 多租户：每个客户项目一份独立的 ShareDev 工作区和登录会话，切换客户不串号。

## 安装

在 DSH 里让 agent 执行：

```
plugin_manager install_bundle，target = dsh-fxiaoke-sharedev
```

或在 **插件 → 添加插件** 里填入包名。装完重启 DSH，侧边栏出现「纷享销客」。

## 用法

1. 打开侧边栏「纷享销客」，点「新增客户项目」，填企业 EA（形如 `123456_sandbox`）、SaaS 域名、ShareDev 工作区目录（留空则用默认目录）。
2. 点「登录」，按提示在浏览器里完成设备授权。登录态和 EA 绑定，多个客户各自独立。
3. 回到对话，直接说需求即可，例如「看一下客户对象的字段，把 `备注` 改成必填」。

## 工具

| 工具 | 作用 |
|---|---|
| `fxiaoke_tenant_list` | 列出已配置的客户项目与登录状态 |
| `fxiaoke_tenant_add` | 新增 / 更新客户项目，可顺手触发设备授权登录 |
| `fxiaoke_sharedev` | 主工具：执行任意 ShareDev CLI 命令（对象、字段、布局、规则、选项集、全局变量、按钮、APL、审批流、BPM、阶段推进器、OneFlow） |
| `fxiaoke_auth_status` | 查登录状态、是否有待授权登录 |
| `fxiaoke_selfcheck` | 自检插件链路（路由是否注册、页面能否访问） |

## 安全模型

- **写操作 fail-closed**：`push` / `deploy` / `create` / `update` / `delete` / `enable` / `disable` / `publish` / `reset` 等命令，agent 必须显式传 `confirm: true` 才会执行；无法归类的命令一律按写操作处理。
- 会话文件 `.sharedev/session.json` 以 `0600` 权限写入客户工作区，和你的其他代码放在一起，别提交进 Git。
- 客户列表存在 `~/.dsh/fxiaoke-sharedev/tenants.json`，不含凭据。

## 数据位置

| 内容 | 路径 |
|---|---|
| 客户项目列表 | `~/.dsh/fxiaoke-sharedev/tenants.json` |
| 启动日志 | `~/.dsh/fxiaoke-sharedev/boot.log` |
| 登录会话 | `<客户工作区>/.sharedev/session.json` |
| ShareDev 工程 | `<客户工作区>/<EA>/` |

## 依赖

- 运行时依赖纷享销客官方 CLI [`@share-crm/sharedev-cli`](https://www.npmjs.com/package/@share-crm/sharedev-cli)，npm 安装时自动带上。
- 需要 DSH 0.2.x（Web 端），Node.js ≥ 20。

## 链接

- 仓库与文档：https://github.com/QinZiYin1108/dsh-fxiaoke-sharedev
- 问题反馈：https://github.com/QinZiYin1108/dsh-fxiaoke-sharedev/issues

MIT License.
