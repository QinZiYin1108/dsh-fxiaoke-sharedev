// 用真实的 defineTool（@deepseek-ai/dsh-tools）加载 fxiaoke-sharedev 的工具定义，验证 schema 全部合法。
//
// 用法（必须在 Electron-as-node 下运行，因为 DSH 的 app.asar 只有 Electron 能遍历）：
//   PowerShell:
//     $env:DSH_TOOLS_URL = "file:///D:/DeepSeek%20Harness/resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-tools/lib/index.js"
//     $env:ELECTRON_RUN_AS_NODE = "1"
//     & "D:\DeepSeek Harness\DeepSeek Harness.exe" scripts/verify-tools.mjs
//
//   bash:
//     DSH_TOOLS_URL="file:///…/dsh/node_modules/@deepseek-ai/dsh-tools/lib/index.js" \
//     ELECTRON_RUN_AS_NODE=1 "/path/to/DeepSeek Harness" scripts/verify-tools.mjs
//
// 退出码 0 = 通过。
import { readFileSync, writeFileSync, rmSync } from 'node:fs'
import { pathToFileURL, fileURLToPath } from 'node:url'
import path from 'node:path'

const EXPECTED = ['fxiaoke_tenant_list', 'fxiaoke_tenant_add', 'fxiaoke_sharedev', 'fxiaoke_auth_status', 'fxiaoke_selfcheck']

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dir = path.join(root, 'fxiaoke-sharedev')

const toolsUrl = process.env.DSH_TOOLS_URL
if (!toolsUrl) {
  console.error('缺少环境变量 DSH_TOOLS_URL（指向本机 DSH 的 @deepseek-ai/dsh-tools/lib/index.js，file:// URL）。')
  process.exit(2)
}

const src = readFileSync(path.join(dir, 'index.js'), 'utf8')
const patched = src.replace("from '@deepseek-ai/dsh-tools'", `from '${toolsUrl}'`)
if (patched === src) throw new Error('未找到 dsh-tools 导入行')

const tmp = path.join(dir, '.tmp-tools-test.mjs')
writeFileSync(tmp, patched, 'utf8')

const registered = []
const ctx = {
  get: (key) => (key === 'webServer' ? { register: () => () => {}, getOrigin: () => '' } : undefined),
  effect: (fn) => { fn() },
  inject: () => {},
  fiber: { entry: { options: { config: {} } } },
  tools: { register: (def) => { registered.push(def); return () => {} } },
  subprocess: { resolveExecutable: async () => process.execPath, spawn: () => { throw new Error('verify-tools 不应真正执行命令') } },
}

try {
  const mod = await import(pathToFileURL(tmp).href)
  mod.apply(ctx)
  const names = registered.map((d) => d.name)
  for (const want of EXPECTED) {
    if (!names.includes(want)) throw new Error(`缺少工具：${want}（实际：${names.join(',')}）`)
  }
  for (const def of registered) {
    if (typeof def.output?.render !== 'function') throw new Error(def.name + ' 缺少 output.render')
    if (typeof def.execute !== 'function') throw new Error(def.name + ' 缺少 execute')
  }
  console.log('TOOLS_SCHEMA_PASS ' + names.join(','))
} finally {
  rmSync(tmp, { force: true })
}
