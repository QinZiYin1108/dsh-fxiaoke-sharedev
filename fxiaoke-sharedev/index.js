/**
 * 纷享销客 ShareDev 插件（dsh-fxiaoke-sharedev）
 *
 * 封装纷享销客官方 ShareDev CLI，让 AI 代理在多租户（多客户项目）下查看/新建/编辑：
 *   - 对象、字段、布局、规则、选项集、全局变量、按钮（object-dev）
 *   - APL 自定义函数/类（apl）
 *   - 审批流 / BPM / 阶段推进器 / OneFlow 等工作流定义与实例（*-dev / flow / workflow / runtime）
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))

// ShareDev CLI 入口（作为 bundle 依赖由 install_bundle 安装，linked 后从 workspace node_modules 解析）。
let sharedevCliEntry = null
try {
  sharedevCliEntry = require.resolve('@share-crm/sharedev-cli/bin/cli.mjs')
} catch {
  // 依赖尚未安装；工具调用时会给出明确错误，而不是静默失败。
}

// —— 命令安全分类：写操作必须用户明确授权（fail-closed）——

const WRITE_VERBS = new Set([
  'push', 'deploy', 'create', 'update', 'delete', 'remove', 'enable', 'disable',
  'publish', 'unpublish', 'reset', 'set-active', 'install', 'uninstall', 'add',
  'save', 'save-as', 'add-free-config', 'update-free-config', 'delete-free-config',
  'switch-flow-type', 'replace', 'reject', 'complete', 'cancel', 'retry', 'remind',
  'trigger', 'execute', 'reanalysis', 'refresh-handler', 'batch-process',
  'batch-replace', 'handover', 'task-delay', 'task-execute', 'task-complete',
  'task-reject', 'task-remind', 'task-reply', 'task-retrieve', 'task-reanalysis',
  'task-update-complete', 'task-update-and-complete', 'task-change-handler',
  'task-change-free-handler', 'task-form-edit', 'task-carbon-copy',
  'task-add-extra-node', 'task-delete-reply', 'instance-cancel', 'instance-retry',
  'instance-complete', 'retry-task', 'task-complete-create-relate-task',
  'task-after-action-retry',
])

const READ_VERBS = new Set([
  'list', 'pull', 'get', 'detail', 'diff', 'analyze', 'compile', 'info', 'logs',
  'query', 'status', 'show', 'validate', 'version', 'help', 'completion',
  'candidate-editable-check', 'can-refuse-tasks', 'get-approval-config-list',
  'get-current-instance', 'expression-check', 'expression-debug',
  'instance-detail', 'instance-detail-change', 'instance-id-by-object',
  'instance-list', 'instance-log', 'log-detail', 'log-header', 'get-instance-list',
  'get-instance-logs', 'get-instance-form', 'get-task-info', 'get-task-list-by-lane',
  'get-app-actions', 'basic-info', 'get-history', 'definition-by-id', 'conf',
  'active', 'link-list', 'element-find', 'element-suits', 'manage-count',
  'one-instance-get-current-block-tasks', 'opinion-list', 'handover-logs',
  'priorities', 'task-buttons', 'task-extra-data', 'task-default-form-edit',
  'feed-detail', 'preview-tasks', 'login', 'logout',
])

const HELPISH = new Set(['--help', '-h', '--version', '-V'])

function classifyArgs(args) {
  if (args.some((a) => HELPISH.has(a))) return 'read'
  // 只看命令路径（第一个选项之前的部分），避免把 --bind AccountObj 这类选项值当成命令。
  const firstOption = args.findIndex((a) => a.startsWith('-'))
  const commandPath = (firstOption === -1 ? args : args.slice(0, firstOption)).filter((a) => a.trim() !== '')
  if (commandPath.length === 0) return 'read'
  if (commandPath.some((t) => WRITE_VERBS.has(t))) return 'write'
  if (READ_VERBS.has(commandPath[commandPath.length - 1])) return 'read'
  return 'write' // 未知命令一律按写操作处理
}

function isAuthLogin(args) {
  return args.length >= 2 && args[0] === 'auth' && args[1] === 'login'
}

// —— 运行时辅助 ——

async function resolveNode(ctx) {
  try {
    return { path: await ctx.subprocess.resolveExecutable('node'), electronAsNode: false }
  } catch {
    // 回退：把当前进程可执行文件当作 Node 运行（Electron 在 ELECTRON_RUN_AS_NODE=1 下即 Node）。
    return { path: process.execPath, electronAsNode: true }
  }
}

// —— 客户项目存储 ——
// 租户清单落在插件自己的数据目录，而不是 profile 的 cordis.patch.yml：当前 Desktop 运行时
// 重建 profile patch 会失败（"profile reload requires the root Include entry"），
// 走 configEditor/settings 的写入一律失败，因此改用独立 JSON 文件 + 本机 HTTP 路由供页面读写。
const DATA_DIR = path.join(homedir(), '.dsh', 'fxiaoke-sharedev')
const DATA_FILE = path.join(DATA_DIR, 'tenants.json')
const BOOT_LOG = path.join(DATA_DIR, 'boot.log')

function normalizeTenant(t) {
  return {
    name: String(t?.name ?? '').trim(),
    ea: String(t?.ea ?? '').trim(),
    domain: String(t?.domain ?? '').trim(),
    workspace: String(t?.workspace ?? '').trim(),
  }
}

function readTenants() {
  try {
    const parsed = JSON.parse(readFileSync(DATA_FILE, 'utf8'))
    const list = Array.isArray(parsed) ? parsed : parsed?.tenants
    return Array.isArray(list) ? list.map(normalizeTenant).filter((t) => t.name) : []
  } catch {
    return []
  }
}

function writeTenants(list) {
  mkdirSync(DATA_DIR, { recursive: true })
  const normalized = list
    .map(normalizeTenant)
    .filter((t) => t.name)
    .map((t) => ({ ...t, workspace: t.workspace || path.join(DATA_DIR, 'workspaces', t.name) }))
  const tmp = `${DATA_FILE}.tmp`
  writeFileSync(tmp, JSON.stringify({ tenants: normalized }, null, 2), 'utf8')
  renameSync(tmp, DATA_FILE)
  return readTenants()
}

function upsertTenant(tenant) {
  const list = readTenants()
  const idx = list.findIndex((t) => t.name === tenant.name)
  if (idx >= 0) list[idx] = tenant
  else list.push(tenant)
  return writeTenants(list)
}

function bootLog(line) {
  try {
    mkdirSync(DATA_DIR, { recursive: true })
    appendFileSync(BOOT_LOG, `${new Date().toISOString()} ${line}\n`, 'utf8')
  } catch {
    // 诊断日志失败不影响插件工作。
  }
}

// sharedev 只认「当前目录或上层目录」里的 .sharedev/settings.json；
// 而 `sharedev init` 会在工作区下再建一个 <EA> 子目录放工程，所以这里要能自己找下去一层。
function resolveProjectDir(workspace) {
  const hasSettings = (dir) => existsSync(path.join(dir, '.sharedev', 'settings.json'))
  if (hasSettings(workspace)) return workspace
  let children = []
  try {
    children = readdirSync(workspace, { withFileTypes: true })
      .filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules')
      .map((e) => path.join(workspace, e.name))
  } catch { return workspace }
  const projects = children.filter(hasSettings)
  if (projects.length === 1) return projects[0]
  return workspace
}

function resolveTenant(name) {
  const tenants = readTenants()
  if (name) {
    const t = tenants.find((x) => x.name === name)
    if (!t) throw new Error(`未找到客户项目「${name}」。可用：${tenants.map((x) => x.name).join('、') || '（无）'}`)
    return t
  }
  return tenants[0] ?? null
}

// —— 侧边栏保存页使用的本机 HTTP 接口 ——
// 浏览器可达的路由必须走 ctx.connection.fetch（Web GUI 的 /api 通道），
// webServer 上注册的命名路由不在这条链路上（未命中会被 SPA fallback 接走，非 GET/HEAD 直接 405）。

const API_PATH = '/api/fxiaoke/tenants'
const LOGIN_PATH = '/api/fxiaoke/login'
const LOGIN_STATUS_PATH = '/api/fxiaoke/login-status'
const REFRESH_PATH = '/api/fxiaoke/refresh'
const MAX_BODY = 1_000_000

// accessToken 只有 2 小时（服务端固定 expiresIn=7200），但 refreshToken 可以无限次续期：
// 这里做「提前 30 分钟续期 + 每 20 分钟巡检」的保活，AI 调用与页面都不需要人工重登。
const REFRESH_AHEAD_MS = 30 * 60 * 1000
const KEEPALIVE_INTERVAL_MS = 20 * 60 * 1000

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

async function handleApi(request) {
  const url = new URL(request.url, 'http://localhost')
  if (url.pathname === LOGIN_PATH) {
    if (request.method !== 'POST') return jsonResponse({ error: 'method not allowed' }, 405)
    const body = await readJsonBody(request)
    if (body.error) return body.error
    const tenant = resolveTenant(body.value?.tenant)
    const started = await startDeviceLogin(tenant)
    return jsonResponse({
      tenant: started.tenantKey,
      url: started.record.url,
      code: started.record.userCode,
      clearedStaleLock: started.clearedLock,
    })
  }
  if (url.pathname === REFRESH_PATH) {
    if (request.method !== 'POST') return jsonResponse({ error: 'method not allowed' }, 405)
    const body = await readJsonBody(request)
    if (body.error) return body.error
    const tenant = resolveTenant(body.value?.tenant)
    const projectDir = tenant ? resolveProjectDir(tenant.workspace) : __dirname
    const result = await refreshWorkspaceSession(projectDir)
    bootLog(`refresh: tenant=${tenant ? tenant.name : '(default)'} ok=${result.ok} ${result.reason ?? ''}`)
    return jsonResponse({ tenant: tenant ? tenant.name : '(default)', ...result, session: readSessionState(projectDir) }, result.ok ? 200 : 500)
  }
  if (url.pathname === LOGIN_STATUS_PATH) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return jsonResponse({ error: 'method not allowed' }, 405)
    const name = url.searchParams.get('tenant') || ''
    const tenant = resolveTenant(name || undefined)
    const tenantKey = tenant ? tenant.name : '(default)'
    const projectDir = tenant ? resolveProjectDir(tenant.workspace) : __dirname
    const rec = activeLogins.get(tenantKey)
    return jsonResponse({
      tenant: tenantKey,
      pending: rec !== undefined && rec.status === 'waiting_authorization',
      pendingCode: rec?.userCode ?? '',
      pendingStatus: rec?.status ?? '',
      pendingError: rec?.error ?? '',
      autoRefresh: { enabled: true, keepaliveMinutes: KEEPALIVE_INTERVAL_MS / 60000, refreshAheadMinutes: REFRESH_AHEAD_MS / 60000 },
      session: readSessionState(projectDir),
    })
  }
  if (request.method === 'GET' || request.method === 'HEAD') {
    return jsonResponse({ tenants: readTenants() })
  }
  if (request.method === 'POST') {
    const body = await readJsonBody(request)
    if (body.error) return body.error
    const incoming = Array.isArray(body.value) ? body.value : body.value?.tenants
    if (!Array.isArray(incoming)) return jsonResponse({ error: '缺少 tenants 数组' }, 400)
    const invalid = incoming.find((t) => typeof t?.name !== 'string' || t.name.trim() === '')
    if (invalid !== undefined) return jsonResponse({ error: '每个客户项目都需要 name' }, 400)
    return jsonResponse({ tenants: writeTenants(incoming) })
  }
  return jsonResponse({ error: 'method not allowed' }, 405)
}

async function readJsonBody(request) {
  try {
    const text = await request.text()
    if (text.length > MAX_BODY) return { error: jsonResponse({ error: '请求体过大' }, 413) }
    return { value: text ? JSON.parse(text) : {} }
  } catch {
    return { error: jsonResponse({ error: '请求体不是合法 JSON' }, 400) }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// —— ShareDev 设备授权登录（进程内实现）——
// sharedev CLI 的 `auth login` 会起一个交互式子进程，在无 TTY 环境下直接 abort（退出码 0x40000015），
// 而且它只把会话写进全局钥匙串、不落工作区。这里直接调用 sharecrm-cli 的 deviceFlow：
// 拿设备码 → 拿到链接交给用户 → 后台轮询 → 把会话写进 <工作区>/.sharedev/session.json。
const LOGIN_API_URL = 'https://open.fxiaoke.com/cli/'

function loadDeviceFlow() {
  const localRequire = createRequire(path.join(__dirname, 'index.js'))
  return localRequire('@share-crm/sharecrm-cli/dist/core/auth/deviceFlow.js')
}

// 上次 CLI 崩溃留下的 session.lock 会让后续命令卡住，这里按 pid 存活情况清理。
function clearStaleLock() {
  const lock = path.join(homedir(), '.sharecrm-cli', 'session.lock')
  try {
    if (!existsSync(lock)) return false
    let pid = 0
    try {
      pid = Number(JSON.parse(readFileSync(lock, 'utf8'))?.pid) || 0
    } catch {
      pid = 0
    }
    if (pid > 0) {
      try {
        process.kill(pid, 0)
        return false
      } catch {
        // 进程已退出，锁是残留
      }
    }
    rmSync(lock, { force: true })
    return true
  } catch {
    return false
  }
}

function writeWorkspaceSession(projectDir, session) {
  const dir = path.join(projectDir, '.sharedev')
  mkdirSync(dir, { recursive: true })
  const expires = typeof session.tokenExpireAt === 'number'
    ? session.tokenExpireAt
    : Date.now() + (Number(session.expiresIn) || 7200) * 1000
  const payload = {
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    tokenExpireAt: expires,
    scope: session.scope,
    userId: session.userId,
    appId: session.appId,
    apiUrl: session.apiUrl || LOGIN_API_URL,
  }
  const file = path.join(dir, 'session.json')
  writeFileSync(file, JSON.stringify(payload, null, 2), { mode: 0o600 })
  return file
}

// 进行中的设备授权：key = 客户项目名（或 '(default)'）。
const activeLogins = new Map()

// 工作区会话状态（.sharedev/session.json），给侧边栏页面显示登录态。
function readSessionState(projectDir) {
  const file = path.join(projectDir, '.sharedev', 'session.json')
  if (!existsSync(file)) return { loggedIn: false, userId: '', expireAt: '', apiUrl: '', file }
  try {
    const s = JSON.parse(readFileSync(file, 'utf8'))
    const expireAt = typeof s.tokenExpireAt === 'number' ? s.tokenExpireAt : 0
    const hasToken = typeof s.accessToken === 'string' && s.accessToken !== ''
    return {
      // accessToken 过期不代表失效：CLI 会用 refreshToken 自动续期，因此只按"有没有会话"判断。
      loggedIn: hasToken,
      expired: hasToken && expireAt > 0 && expireAt <= Date.now(),
      userId: s.userId === undefined ? '' : String(s.userId),
      expireAt: expireAt > 0 ? new Date(expireAt).toISOString() : '',
      apiUrl: typeof s.apiUrl === 'string' ? s.apiUrl : '',
      file,
    }
  } catch {
    return { loggedIn: false, expired: false, userId: '', expireAt: '', apiUrl: '', file }
  }
}

// 用 refreshToken 换新 accessToken 并原子回写工作区会话（与 sharedev CLI 的续期行为一致）。
async function refreshWorkspaceSession(projectDir) {
  const file = path.join(projectDir, '.sharedev', 'session.json')
  if (!existsSync(file)) return { ok: false, reason: 'no_session' }
  let session
  try {
    session = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return { ok: false, reason: 'session_unreadable' }
  }
  if (typeof session.refreshToken !== 'string' || session.refreshToken === '' || !session.appId || !session.apiUrl) {
    return { ok: false, reason: 'no_refresh_token' }
  }
  try {
    const base = new URL(session.apiUrl).origin + '/'
    const response = await fetch(new URL('oauth2.0/token', base), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ appId: session.appId, grantType: 'refresh_token', refreshToken: session.refreshToken }),
    })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok || payload.errorCode !== 0 || !payload.accessToken || typeof payload.expiresIn !== 'number' || payload.expiresIn <= 0) {
      return { ok: false, reason: 'refresh_failed', detail: payload?.errorMessage ?? `HTTP ${response.status}` }
    }
    const next = {
      ...session,
      accessToken: payload.accessToken,
      // OAuth 续期允许不回发 refreshToken：沿用旧值即可无限续期。
      refreshToken: payload.refreshToken || session.refreshToken,
      tokenExpireAt: Date.now() + payload.expiresIn * 1000,
    }
    const tmp = file + '.tmp'
    writeFileSync(tmp, JSON.stringify(next, null, 2), { mode: 0o600 })
    renameSync(tmp, file)
    return {
      ok: true,
      // 服务端在同一有效期内会回发同一枚 accessToken，此时剩余时间不变，不算真正续期。
      unchanged: payload.accessToken === session.accessToken,
      expiresInSec: payload.expiresIn,
      expireAt: new Date(next.tokenExpireAt).toISOString(),
      remainMinutes: Math.max(0, Math.round((next.tokenExpireAt - Date.now()) / 60000)),
    }
  } catch (error) {
    return { ok: false, reason: 'network_error', detail: error instanceof Error ? error.message : String(error) }
  }
}

// 巡检：任何会话剩余有效期不足 REFRESH_AHEAD_MS 就主动续期，避免 AI 调用或页面落在过期窗口里。
async function keepAliveSweep() {
  let tenants = []
  try {
    tenants = readTenants()
  } catch {
    return
  }
  for (const tenant of tenants) {
    try {
      const projectDir = resolveProjectDir(tenant.workspace)
      const state = readSessionState(projectDir)
      if (!state.loggedIn) continue
      const remain = state.expireAt ? Date.parse(state.expireAt) - Date.now() : 0
      if (remain > REFRESH_AHEAD_MS) continue
      const result = await refreshWorkspaceSession(projectDir)
      bootLog(`keepalive: tenant=${tenant.name} ok=${result.ok} ${result.ok ? result.expireAt : result.reason ?? ''}`)
    } catch (error) {
      bootLog(`keepalive: tenant=${tenant.name} error ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}

async function startDeviceLogin(tenant) {
  const flow = loadDeviceFlow()
  const clearedLock = clearStaleLock()
  const projectDir = tenant ? resolveProjectDir(tenant.workspace) : __dirname
  const tenantKey = tenant ? tenant.name : '(default)'
  const code = await flow.requestDeviceCode('sharedev-cli', undefined, 'sharedev-cli')
  const record = {
    userCode: code.userCode,
    url: code.verificationUrl,
    deviceCode: code.deviceCode,
    startedAt: Date.now(),
    status: 'waiting_authorization',
    error: '',
    sessionFile: '',
  }
  activeLogins.set(tenantKey, record)

  // 后台轮询（不 await：授权可能等几分钟，不能阻塞工具/接口返回）。
  Promise.resolve()
    .then(() => flow.pollDeviceAuthorization(code.deviceCode, code.interval))
    .then((session) => {
      record.sessionFile = writeWorkspaceSession(projectDir, session)
      record.status = 'authorized'
      bootLog(`login: authorized tenant=${tenantKey} user=${session.userId} file=${record.sessionFile}`)
    })
    .catch((error) => {
      record.status = 'failed'
      record.error = error instanceof Error ? error.message : String(error)
      bootLog(`login: failed tenant=${tenantKey} ${record.error}`)
    })

  return { tenantKey, projectDir, record, clearedLock }
}

export const name = 'fxiaoke-sharedev'
export const inject = ['tools', 'subprocess']

export function apply(ctx) {
  // 首次运行：把旧版写在 profile 配置里的租户清单迁移到独立文件。
  if (!existsSync(DATA_FILE)) {
    const legacy = ctx.fiber?.entry?.options?.config?.tenants
    if (Array.isArray(legacy) && legacy.length > 0) writeTenants(legacy)
  }

  // 侧边栏保存页用它读写客户项目（走 Web GUI 的 /api 通道）。connection 缺失时工具功能不受影响。
  const ROUTES = [
    { path: API_PATH, methods: ['GET', 'POST'] },
    { path: LOGIN_PATH, methods: ['POST'] },
    { path: LOGIN_STATUS_PATH, methods: ['GET'] },
    { path: REFRESH_PATH, methods: ['POST'] },
  ]
  let routeReady = false
  const registerRoute = (connection) => {
    if (routeReady) return
    routeReady = true
    for (const route of ROUTES) registerOneRoute(connection, route)
  }
  const registerOneRoute = (connection, route) => {
    bootLog('route: registering ' + route.path)
    ctx.effect(() => {
      let dispose
      let disposed = false
      Promise.resolve(connection.fetch.register({
        path: route.path,
        methods: route.methods,
        requestBody: 'buffered',
        fetch: (request) => handleApi(request).catch((error) => jsonResponse({ error: String(error?.message ?? error) }, 500)),
      })).then((off) => {
        if (disposed) {
          void off()
        } else {
          dispose = off
          bootLog('route: registered ' + route.path)
        }
      }, (error) => bootLog('route: register failed ' + route.path + ' ' + String(error)))
      return () => {
        disposed = true
        void dispose?.()
      }
    })
  }

  const immediate = ctx.get('connection')
  if (immediate?.fetch) {
    registerRoute(immediate)
  } else {
    bootLog('route: connection not ready at apply, waiting')
    // 服务晚于本插件提供时，等它就绪再注册（cordis 的延迟注入）。
    try {
      ctx.inject(['connection'], (scope) => {
        bootLog('route: connection injected')
        if (scope.connection?.fetch) registerRoute(scope.connection)
        else bootLog('route: connection without fetch')
      })
    } catch (error) {
      bootLog('route: inject failed ' + String(error))
    }
  }

  // —— 令牌保活：每 20 分钟巡检一次，剩余不足 30 分钟的会话自动续期 ——
  ctx.effect(() => {
    const timer = setInterval(() => { void keepAliveSweep() }, KEEPALIVE_INTERVAL_MS)
    if (typeof timer.unref === 'function') timer.unref()
    // 启动后稍等片刻再扫一轮，避免和 DSH 启动抢资源。
    const first = setTimeout(() => { void keepAliveSweep() }, 15_000)
    if (typeof first.unref === 'function') first.unref()
    return () => {
      clearInterval(timer)
      clearTimeout(first)
    }
  })

  // —— 列出客户项目 ——
  ctx.tools.register(defineTool({
    name: 'fxiaoke_tenant_list',
    description: '列出已配置的纷享销客客户项目（ShareDev 工作区）。每个客户项目对应一个独立租户，有自己的 EA、域名、工作区目录与登录会话。',
    parameters: {},
    output: {
      schema: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: { name: { type: 'string' }, ea: { type: 'string' }, domain: { type: 'string' }, workspace: { type: 'string' } },
        },
      },
      render: (_args, value) => {
        if (value.length === 0) return [{ type: 'text', text: '（尚未配置任何客户项目。可在侧边栏「纷享销客」页填写企业 EA + SaaS 域名，或调用 fxiaoke_tenant_add。）' }]
        return [{ type: 'text', text: value.map((t, i) => {
          const bits = [`${i + 1}. ${t.name}`]
          if (t.ea) bits.push(`EA=${t.ea}`)
          if (t.domain) bits.push(`domain=${t.domain}`)
          if (t.workspace) bits.push(`workspace=${t.workspace}`)
          return bits.join('  ')
        }).join('\n') }]
      },
    },
    execute: () => readTenants().map((t) => ({ name: t.name, ea: t.ea, domain: t.domain, workspace: t.workspace })),
  }))

  // —— 添加/更新客户项目 ——
  ctx.tools.register(defineTool({
    name: 'fxiaoke_tenant_add',
    description: '添加或更新一个纷享销客客户项目。name 为项目名（唯一标识）；ea 为企业 EA；domain 为公网 SaaS 域名（完整 URL）；workspace 为该客户的 ShareDev 工作区目录绝对路径，省略则自动分配到插件数据目录下。',
    parameters: {
      name: { type: 'string', required: true, description: '客户项目名（唯一标识）。' },
      ea: { type: 'string', description: '企业 EA（纷享销客企业标识）。' },
      domain: { type: 'string', description: '公网 SaaS 域名，例如 https://www.fxiaoke.com。' },
      workspace: { type: 'string', description: 'ShareDev 工作区目录绝对路径；省略则使用插件数据目录下的 workspaces/<项目名>。' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { name: { type: 'string' }, ea: { type: 'string' }, domain: { type: 'string' }, workspace: { type: 'string' }, count: { type: 'number' } },
      },
      render: (_args, value) => {
        const bits = [`已保存客户「${value.name}」`]
        if (value.ea) bits.push(`EA=${value.ea}`)
        if (value.domain) bits.push(`domain=${value.domain}`)
        bits.push(`workspace=${value.workspace}`)
        bits.push(`（当前共 ${value.count} 个客户项目）`)
        return [{ type: 'text', text: bits.join('，') + '。' }]
      },
    },
    execute: async (args) => {
      const tenant = normalizeTenant({
        name: args.name,
        ea: args.ea ?? '',
        domain: args.domain ?? '',
        workspace: args.workspace ?? '',
      })
      const saved = upsertTenant(tenant)
      const stored = saved.find((t) => t.name === tenant.name) ?? tenant
      return { ...stored, count: saved.length }
    },
  }))

  // —— 运行 ShareDev CLI 命令 ——
  ctx.tools.register(defineTool({
    name: 'fxiaoke_sharedev',
    description:
      '在指定纷享销客客户项目工作区运行 ShareDev CLI 命令，用于查看/新建/编辑对象、字段、布局、规则、选项集、全局变量、按钮、APL 代码，以及审批流/BPM/阶段推进器/OneFlow 等工作流定义与实例。\n' +
      'args 是命令与参数数组，例如 ["--help"]、["object-dev","object","list"]、["apl","pull"]、["approval-dev","def","list"]。\n' +
      'auth login 会发起设备授权：立即返回浏览器授权链接与验证码，后台等待用户授权。\n' +
      '写操作（push/deploy/create/update/delete/enable/publish/reset 等任何远端变更）必须先把 confirm 显式设为 true；只有在用户明确授权该具体变更后才能这样做。',
    parameters: {
      tenant: { type: 'string', description: '客户项目名（见 fxiaoke_tenant_list）；省略则使用第一个客户项目。' },
      args: { type: 'array', items: { type: 'string' }, required: true, description: 'sharedev 命令与参数，如 ["object-dev","object","list"]。' },
      confirm: { type: 'boolean', description: '写操作必须显式 true（需用户明确授权该具体变更）。' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          command: { type: 'string' },
          tenant: { type: 'string' },
          cwd: { type: 'string' },
          exitCode: { type: 'string' },
          stdout: { type: 'string' },
          stderr: { type: 'string' },
          mode: { type: 'string' },
          status: { type: 'string' },
          deviceCode: { type: 'string' },
          url: { type: 'string' },
          nextStep: { type: 'string' },
        },
      },
      render: (_args, value) => {
        const blocks = []
        if (value.mode === 'device_auth') {
          if (value.deviceCode) {
            blocks.push({
              type: 'text',
              text: `【设备授权】请用户在浏览器打开：\n${value.url}\n\n并输入设备验证码：${value.deviceCode}`,
            })
          }
          if (value.stdout) blocks.push({ type: 'text', text: value.stdout })
          if (value.stderr) blocks.push({ type: 'text', text: '[stderr]\n' + value.stderr })
          if (value.nextStep) blocks.push({ type: 'text', text: value.nextStep })
          return blocks
        }
        if (value.stdout) blocks.push({ type: 'text', text: value.stdout })
        if (value.stderr) blocks.push({ type: 'text', text: '[stderr]\n' + value.stderr })
        blocks.push({ type: 'text', text: `\n[exit code: ${value.exitCode}]` })
        return blocks
      },
    },
    timeoutMs: 120000,
    execute: async (args) => {
      if (!sharedevCliEntry) {
        throw new Error('未找到 @share-crm/sharedev-cli。请通过插件管理安装本插件（install_bundle 会自动安装依赖）。')
      }
      if (!Array.isArray(args.args) || args.args.length === 0) {
        throw new Error('args 不能为空。例如 ["--help"] 或 ["object-dev","object","list"]。')
      }

      const authLogin = isAuthLogin(args.args)
      const kind = authLogin ? 'auth' : classifyArgs(args.args)
      if (kind === 'write' && args.confirm !== true) {
        throw new Error(
          '该命令属于写操作（push/deploy/create/update/delete/enable/publish/reset 等）。' +
          '只有在用户明确授权该具体变更后，才能把 confirm 显式设为 true 重新执行。',
        )
      }

      const tenant = resolveTenant(args.tenant)
      const cwd = tenant ? resolveProjectDir(tenant.workspace) : __dirname
      const tenantKey = tenant ? tenant.name : '(default)'

      // 设备授权登录：进程内跑 deviceFlow，立刻把链接给用户，后台轮询并把会话写进工作区。
      if (authLogin) {
        const started = await startDeviceLogin(tenant)
        const record = started.record
        return {
          command: args.args.join(' '),
          tenant: started.tenantKey,
          cwd: started.projectDir,
          mode: 'device_auth',
          status: 'waiting_authorization',
          deviceCode: record.userCode,
          url: record.url,
          stdout: `设备验证码: ${record.userCode}\n授权链接: ${record.url}\n` +
            (started.clearedLock ? '（已清理上次崩溃残留的 session.lock）\n' : ''),
          nextStep: '请让用户在浏览器打开上述链接完成授权；授权完成后调用 fxiaoke_auth_status 确认登录状态。',
        }
      }

      const node = await resolveNode(ctx)
      const env = {}
      if (node.electronAsNode) env.ELECTRON_RUN_AS_NODE = '1'

      const handle = ctx.subprocess.spawn({
        argv: [node.path, sharedevCliEntry, ...args.args],
        cwd,
        stdio: {
          stdin: 'ignore',
          stdout: { maxBytes: 500000, spill: { maxBytes: 2000000 } },
          stderr: { maxBytes: 500000, spill: { maxBytes: 2000000 } },
        },
        graceMs: 60000,
        env,
      })

      const outcome = await handle.done
      const stdout = handle.collected?.stdout?.readFrom(0)?.text ?? ''
      const stderr = handle.collected?.stderr?.readFrom(0)?.text ?? ''
      const exitCode = outcome.exitCode === null ? `signal:${outcome.signal}` : String(outcome.exitCode)

      return {
        command: args.args.join(' '),
        tenant: tenantKey,
        cwd,
        exitCode,
        stdout,
        stderr,
      }
    },
  }))

  // —— 查看登录状态 ——
  ctx.tools.register(defineTool({
    name: 'fxiaoke_auth_status',
    description: '查看指定客户项目的 ShareDev 登录状态，并报告是否有正在等待浏览器授权的设备登录（由 fxiaoke_sharedev auth login 发起）。',
    parameters: {
      tenant: { type: 'string', description: '客户项目名；省略则使用第一个客户项目。' },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          tenant: { type: 'string' },
          pendingDeviceAuth: { type: 'boolean' },
          pendingCode: { type: 'string' },
          sessionFile: { type: 'string' },
          exitCode: { type: 'string' },
          raw: { type: 'string' },
        },
      },
      render: (_args, value) => {
        const blocks = []
        if (value.pendingDeviceAuth) {
          blocks.push({ type: 'text', text: `⚠️ 正在等待浏览器授权，设备验证码：${value.pendingCode || '(未知)'}` })
        }
        if (value.sessionFile) blocks.push({ type: 'text', text: `已写入会话：${value.sessionFile}` })
        if (value.raw) blocks.push({ type: 'text', text: value.raw })
        blocks.push({ type: 'text', text: `\n[exit code: ${value.exitCode}]` })
        return blocks
      },
    },
    timeoutMs: 30000,
    execute: async (args) => {
      if (!sharedevCliEntry) throw new Error('未找到 @share-crm/sharedev-cli。')
      const tenant = resolveTenant(args.tenant)
      const cwd = tenant ? resolveProjectDir(tenant.workspace) : __dirname
      const tenantKey = tenant ? tenant.name : '(default)'

      // 清理已结束的设备登录记录
      const rec = activeLogins.get(tenantKey)
      if (rec && rec.status === 'failed') activeLogins.delete(tenantKey)
      const pending = rec !== undefined && rec.status === 'waiting_authorization'

      const node = await resolveNode(ctx)
      const env = {}
      if (node.electronAsNode) env.ELECTRON_RUN_AS_NODE = '1'

      const handle = ctx.subprocess.spawn({
        argv: [node.path, sharedevCliEntry, 'auth', 'status'],
        cwd,
        stdio: {
          stdin: 'ignore',
          stdout: { maxBytes: 100000 },
          stderr: { maxBytes: 100000 },
        },
        graceMs: 15000,
        env,
      })
      const outcome = await handle.done
      const out = handle.collected?.stdout?.readFrom(0)?.text ?? ''
      const err = handle.collected?.stderr?.readFrom(0)?.text ?? ''
      const combined = [out, err].filter((s) => s && s.trim()).join('\n').trim()
      const raw = combined || (outcome.exitCode === 0 ? '(无输出)' : '') || '(无输出)'
      const exitCode = outcome.exitCode === null ? `signal:${outcome.signal}` : String(outcome.exitCode)

      return { tenant: tenantKey, pendingDeviceAuth: pending, pendingCode: rec?.userCode ?? '', sessionFile: rec?.sessionFile ?? '', exitCode, raw }
    },
  }))

  // —— 自检：确认侧边栏页面用的 HTTP 链路在真实运行环境里通 ——
  ctx.tools.register(defineTool({
    name: 'fxiaoke_selfcheck',
    description: '自检插件在本机 Web GUI 上的读写链路：确认 /api/fxiaoke/tenants 路由已注册、浏览器可访问，并返回真实 HTTP 状态。页面保存异常时先跑这个。',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          routeRegistered: { type: 'boolean' },
          connectionFound: { type: 'boolean' },
          origin: { type: 'string' },
          getStatus: { type: 'string' },
          postStatus: { type: 'string' },
          detail: { type: 'string' },
          bootLog: { type: 'array', items: { type: 'string' } },
        },
      },
      render: (_args, value) => [{ type: 'text', text: [
        `路由已注册：${value.routeRegistered ? '是' : '否'}`,
        `找到 connection 服务：${value.connectionFound ? '是' : '否'}`,
        `GUI 地址：${value.origin || '(未知)'}`,
        `GET  ${API_PATH} → ${value.getStatus}`,
        `POST ${API_PATH} → ${value.postStatus}`,
        value.detail ? `详情：${value.detail}` : '',
        value.bootLog.length > 0 ? `启动日志：\n${value.bootLog.join('\n')}` : '启动日志：空',
      ].filter(Boolean).join('\n') }],
    },
    timeoutMs: 20000,
    execute: async () => {
      const connection = ctx.get('connection')
      const webServer = ctx.get('webServer')
      let origin = ''
      try {
        origin = (typeof webServer?.getOrigin === 'function' ? webServer.getOrigin() : '') || ''
      } catch {
        origin = ''
      }

      const result = {
        routeRegistered: routeReady,
        connectionFound: Boolean(connection?.fetch),
        origin,
        getStatus: '(未测试)',
        postStatus: '(未测试)',
        detail: '',
        bootLog: [],
      }

      if (!origin) result.detail = '拿不到 Web GUI 地址（webServer.getOrigin 不可用）'
      else if (!connection?.fetch) result.detail = '没有 connection.fetch，无法注册浏览器可达路由'
      else {
        const base = typeof connection.authenticatedUrl === 'function' ? connection.authenticatedUrl(origin) : origin
        const url = new URL(API_PATH, base).href
        try {
          const getRes = await fetch(url, { method: 'GET' })
          const getText = await getRes.text()
          result.getStatus = `${getRes.status} ${getText.slice(0, 120)}`
          const postRes = await fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ tenants: readTenants() }),
          })
          const postText = await postRes.text()
          result.postStatus = `${postRes.status} ${postText.slice(0, 120)}`
        } catch (error) {
          result.detail = `请求失败：${String(error?.message ?? error)}`
        }
      }

      try {
        result.bootLog = readFileSync(BOOT_LOG, 'utf8').trim().split('\n').slice(-6)
      } catch {
        result.bootLog = []
      }
      return result
    },
  }))
}
