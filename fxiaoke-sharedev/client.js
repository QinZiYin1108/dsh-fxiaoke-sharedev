/**
 * 纷享销客插件浏览器侧（dsh-fxiaoke-sharedev）。
 * 在侧边栏注册「纷享销客」入口，点击后在右侧主栏打开客户项目管理页：
 * 手填客户 EA + SaaS 域名 + ShareDev 工作区，保存到插件自己的数据文件；
 * 并提供一键设备授权登录（Host 半通过 /api/fxiaoke/* 暴露）。
 */
window.__ModuleLoader__.load({
  id: 'dsh-fxiaoke-sharedev',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useState, useCallback, useRef } = React

    const PANEL_ID = 'fxiaoke'
    const API = '/api/fxiaoke/tenants'
    const LOGIN_API = '/api/fxiaoke/login'
    const STATUS_API = '/api/fxiaoke/login-status'
    const REFRESH_API = '/api/fxiaoke/refresh'
    const TOGGLE_API = '/api/fxiaoke/tenant-toggle'

    const S = {
      // 面板本身是 flex 列容器（overflow hidden），内容变长后必须有自个子滚动区，否则会被裁掉看不到下面的表单。
      scroll: { flex: '1 1 0%', minHeight: 0, height: '100%', overflowY: 'auto', overflowX: 'hidden', boxSizing: 'border-box' },
      page: { padding: '32px 40px', maxWidth: 760, margin: '0 auto', fontFamily: 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif' },
      h1: { fontSize: 22, fontWeight: 600, margin: '0 0 6px', color: 'var(--dsh-fg, #1f2328)' },
      sub: { color: 'var(--dsh-fg-secondary, #8a8f98)', fontSize: 13, margin: '0 0 24px', lineHeight: 1.6 },
      card: { border: '1px solid var(--dsh-border, #e5e7eb)', borderRadius: 10, padding: 16, marginBottom: 12, background: 'var(--dsh-bg-card, #fff)' },
      row: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
      name: { fontWeight: 600, fontSize: 15 },
      meta: { color: 'var(--dsh-fg-secondary, #6b7280)', fontSize: 13, marginTop: 6, lineHeight: 1.7 },
      btn: { border: '1px solid var(--dsh-border, #e5e7eb)', background: 'var(--dsh-bg-card, #fff)', color: '#dc2626', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 },
      btnEdit: { border: '1px solid #dbeafe', background: '#fff', color: '#2563eb', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 },
      btnLogin: { border: '1px solid #bbf7d0', background: '#fff', color: '#15803d', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 },
      form: { border: '1px solid var(--dsh-border, #e5e7eb)', borderRadius: 10, padding: 18, background: 'var(--dsh-bg-subtle, #fafafa)' },
      label: { display: 'block', fontSize: 12, color: 'var(--dsh-fg-secondary, #6b7280)', margin: '12px 0 4px' },
      input: { width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid var(--dsh-border-strong, #d1d5db)', borderRadius: 6, fontSize: 14, background: 'var(--dsh-bg-card, #fff)', color: 'var(--dsh-fg, #1f2328)' },
      hint: { fontSize: 12, color: 'var(--dsh-fg-secondary, #8a8f98)', marginTop: 4, lineHeight: 1.6 },
      save: { marginTop: 18, background: '#2563eb', color: '#fff', border: 'none', borderRadius: 6, padding: '9px 18px', fontSize: 14, cursor: 'pointer' },
      ok: { marginTop: 10, fontSize: 13, color: '#16a34a' },
      err: { marginTop: 10, fontSize: 13, color: '#dc2626' },
      empty: { color: 'var(--dsh-fg-secondary, #8a8f98)', fontSize: 14, padding: '8px 0 20px' },
      loginBox: { marginTop: 12, border: '1px dashed #bbf7d0', borderRadius: 8, padding: '10px 12px', background: '#f6fef9', fontSize: 13, lineHeight: 1.8 },
      code: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 15, fontWeight: 600, letterSpacing: 1, color: '#15803d' },
      link: { color: '#2563eb', wordBreak: 'break-all' },
      state: { fontSize: 12, marginLeft: 6 },
      badgeOff: { display: 'inline-block', marginLeft: 8, padding: '1px 8px', borderRadius: 999, background: '#f3f4f6', color: '#6b7280', fontSize: 12, fontWeight: 500, verticalAlign: 'middle' },
      badgeOn: { display: 'inline-block', marginLeft: 8, padding: '1px 8px', borderRadius: 999, background: '#ecfdf5', color: '#15803d', fontSize: 12, fontWeight: 500, verticalAlign: 'middle' },
      btnWarn: { border: '1px solid #fde68a', background: '#fff', color: '#b45309', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 },
      badgeEnv: { display: 'inline-block', marginLeft: 8, padding: '1px 8px', borderRadius: 999, background: '#eef2ff', color: '#4338ca', fontSize: 12, fontWeight: 500, verticalAlign: 'middle' },
    }

    function FxiaokeIcon(props) {
      const size = (props && props.size) || 24
      return h('svg', {
        viewBox: '0 0 64 64', width: size, height: size, 'aria-hidden': true,
        style: { display: 'block', pointerEvents: 'none' },
      },
        h('rect', { x: 10, y: 10, width: 44, height: 44, rx: 10, fill: 'none', stroke: 'currentColor', strokeWidth: 5 }),
        h('circle', { cx: 27, cy: 32, r: 6, fill: 'currentColor' }),
        h('circle', { cx: 38, cy: 32, r: 6, fill: 'currentColor' }),
      )
    }

    async function callApi(url, init) {
      const res = await fetch(url, Object.assign({ headers: { 'content-type': 'application/json' } }, init || {}))
      const text = await res.text()
      let body
      try { body = text ? JSON.parse(text) : {} } catch { body = { error: text } }
      if (!res.ok) {
        const hint = res.status === 404 ? '（主机侧路由未注册：插件版本未加载，需重启 DeepSeek Harness）' : ''
        throw new Error((body && body.error ? body.error : 'HTTP ' + res.status) + hint)
      }
      return body
    }

    async function requestTenants(init) {
      const body = await callApi(API, init)
      return Array.isArray(body.tenants) ? body.tenants : []
    }

    const requestLoginStatus = (tenantName) =>
      callApi(STATUS_API + '?tenant=' + encodeURIComponent(tenantName || ''))

    return {
      inject: ['slots'],
      apply(ctx) {
        function TenantPage() {
          const [tenants, setTenants] = useState([])
          const [loaded, setLoaded] = useState(false)
          const [name, setName] = useState('')
          const [env, setEnv] = useState('')
          const [ea, setEa] = useState('')
          const [domain, setDomain] = useState('')
          const [workspace, setWorkspace] = useState('')
          const [msg, setMsg] = useState('')
          const [isErr, setIsErr] = useState(false)
          const [busy, setBusy] = useState(false)
          const [sessions, setSessions] = useState({})
          const [login, setLogin] = useState(null)
          const timers = useRef([])

          const feedback = (text, err) => { setMsg(text); setIsErr(!!err) }

          const clearTimers = () => {
            timers.current.forEach((t) => clearTimeout(t))
            timers.current = []
          }

          const loadSessions = useCallback((list) => {
            (list || []).forEach((t) => {
              requestLoginStatus(t.name).then((st) => {
                setSessions((prev) => Object.assign({}, prev, { [t.name]: st }))
              }, () => { /* 忽略单条查询失败 */ })
            })
          }, [])

          const refresh = useCallback(() => {
            requestTenants().then((list) => {
              setTenants(list)
              setLoaded(true)
              loadSessions(list)
            }, (e) => { setLoaded(true); feedback('读取客户项目失败：' + e.message, true) })
          }, [loadSessions])

          useEffect(() => { refresh(); return clearTimers }, [refresh])

          const persist = (next, okText, onSuccess) => {
            setBusy(true)
            requestTenants({ method: 'POST', body: JSON.stringify({ tenants: next }) }).then((list) => {
              setTenants(list)
              feedback(okText, false)
              if (onSuccess) onSuccess()
            }, (e) => feedback('保存失败：' + e.message, true)).then(() => setBusy(false))
          }

          const save = (ev) => {
            ev && ev.preventDefault()
            if (!name.trim()) { feedback('请填写客户项目名', true); return }
            if (!ea.trim()) { feedback('请填写企业 EA', true); return }
            if (!domain.trim()) { feedback('请填写 SaaS 域名', true); return }
            const tenant = { name: name.trim(), env: env.trim(), ea: ea.trim(), domain: domain.trim(), workspace: workspace.trim() }
            const next = tenants.map((t) => ({ name: t.name, env: t.env, ea: t.ea, domain: t.domain, workspace: t.workspace, enabled: t.enabled !== false }))
            const idx = next.findIndex((t) => t.name === tenant.name)
            // 编辑已停用的客户时保留"已停止使用"状态，不要因为改了个域名就把它重新启用。
            if (idx >= 0) next[idx] = Object.assign({}, tenant, { enabled: next[idx].enabled })
            else next.push(tenant)
            persist(next, '已保存「' + tenant.name + '」', () => {
              setName(''); setEnv(''); setEa(''); setDomain(''); setWorkspace('')
            })
          }

          const remove = (n) => {
            persist(tenants.filter((t) => t.name !== n), '已删除「' + n + '」')
          }

          // 停止/恢复使用：不动配置也不动登录态，只切换"AI 是否还能用它"。
          const toggle = (t) => {
            const enabled = t.enabled === false
            setBusy(true)
            callApi(TOGGLE_API, { method: 'POST', body: JSON.stringify({ name: t.name, enabled }) }).then((r) => {
              setTenants(Array.isArray(r.tenants) ? r.tenants : tenants)
              feedback((enabled ? '已恢复使用「' : '已停止使用「') + t.name + '」', false)
            }, (e) => feedback('操作失败：' + e.message, true)).then(() => setBusy(false))
          }

          const edit = (t) => {
            setName(t.name || ''); setEnv(t.env || ''); setEa(t.ea || ''); setDomain(t.domain || ''); setWorkspace(t.workspace || '')
            if (window.scrollTo) window.scrollTo({ top: 0, behavior: 'smooth' })
          }

          // 设备授权：拿到链接与验证码后，每 2 秒轮询一次登录状态，最多 5 分钟。
          const pollUntilAuthorized = (tenantName, attempt) => {
            const t = setTimeout(() => {
              requestLoginStatus(tenantName).then((st) => {
                setSessions((prev) => Object.assign({}, prev, { [tenantName]: st }))
                if (st.session && st.session.loggedIn) {
                  setLogin((cur) => (cur && cur.tenant === tenantName ? Object.assign({}, cur, { pending: false, done: true }) : cur))
                  return
                }
                if (st.pending && attempt < 150) {
                  pollUntilAuthorized(tenantName, attempt + 1)
                  return
                }
                setLogin((cur) => (cur && cur.tenant === tenantName
                  ? Object.assign({}, cur, { pending: false, done: false, error: st.pendingError || '授权超时或未完成' })
                  : cur))
              }, () => {
                if (attempt < 150) pollUntilAuthorized(tenantName, attempt + 1)
              })
            }, 2000)
            timers.current.push(t)
          }

          // 手动续期：用 refreshToken 换一张 2 小时的新令牌，结果直接回写到工作区会话。
          const renew = (t) => {
            feedback('续期中…', false)
            callApi(REFRESH_API, { method: 'POST', body: JSON.stringify({ tenant: t.name }) }).then((r) => {
              setSessions((prev) => Object.assign({}, prev, { [t.name]: { session: r.session } }))
              const when = r.expireAt ? new Date(r.expireAt).toLocaleString('zh-CN') : ''
              feedback(r.unchanged
                ? '令牌仍在有效期内（剩余约 ' + (r.remainMinutes ?? '?') + ' 分钟），无需续期'
                : '已续期到 ' + (when || '新令牌'), false)
            }, (e) => feedback('续期失败：' + e.message, true))
          }

          const startLogin = (t) => {
            clearTimers()
            setLogin({ tenant: t.name, url: '', code: '', pending: true, done: false, error: '' })
            callApi(LOGIN_API, { method: 'POST', body: JSON.stringify({ tenant: t.name }) }).then((r) => {
              setLogin({ tenant: t.name, url: r.url, code: r.code, pending: true, done: false, error: '' })
              pollUntilAuthorized(t.name, 0)
            }, (e) => {
              setLogin({ tenant: t.name, url: '', code: '', pending: false, done: false, error: e.message })
            })
          }

          const loginStatusText = (t) => {
            const st = sessions[t.name]
            if (!st) return h('span', { style: S.state }, '状态读取中…')
            if (st.session && st.session.loggedIn) {
              const who = '用户 ' + (st.session.userId || '?')
              const when = st.session.expireAt ? new Date(st.session.expireAt).toLocaleString('zh-CN') : ''
              return h('span', { style: { ...S.state, color: st.session.expired ? '#b45309' : '#15803d' } },
                (st.session.expired ? '已登录（令牌已过期，调用时自动续期）' : '已登录') +
                  '（' + who + (when ? ' · 令牌到期 ' + when + ' · 到期前自动续期' : '') + '）')
            }
            if (st.pending) return h('span', { style: { ...S.state, color: '#b45309' } }, '等待浏览器授权（' + (st.pendingCode || '') + '）')
            return h('span', { style: { ...S.state, color: '#b45309' } }, '未登录')
          }

          return h('div', { style: S.scroll },
            h('div', { style: S.page },
            h('h1', { style: S.h1 }, '纷享销客客户项目'),
            h('p', { style: S.sub }, '填写并保存客户企业的 EA 与 SaaS 域名；点「授权登录」完成一次设备授权后，AI 工具即可对该客户项目执行 ShareDev 的查看、新建与编辑操作。同一客户的正式与沙盒请各建一条并填上环境标签（正式 / 沙盒），之后对 AI 说「查沙盒」即可命中对应环境。暂时不用时点「停止使用」，配置与登录态都会保留，随时可恢复。'),
            loaded && tenants.length === 0
              ? h('div', { style: S.empty }, '（尚未配置任何客户项目）')
              : tenants.map((t) => h('div', { key: t.name, style: t.enabled === false ? Object.assign({}, S.card, { opacity: 0.72, background: 'var(--dsh-bg-subtle, #fafafa)' }) : S.card },
                  h('div', { style: S.row },
                    h('div', null,
                      h('div', { style: S.name },
                        t.name,
                        t.env ? h('span', { style: S.badgeEnv }, t.env) : null,
                        h('span', { style: t.enabled === false ? S.badgeOff : S.badgeOn }, t.enabled === false ? '已停止使用' : '使用中'),
                      ),
                      h('div', { style: S.meta },
                        t.env ? '环境：' + t.env : null, t.env ? h('br') : null,
                        'EA：' + (t.ea || '—'), h('br'),
                        '域名：' + (t.domain || '—'), h('br'),
                        '工作区：' + (t.workspace || '—'), h('br'),
                        t.projectDir ? h('span', null, '工程目录：' + t.projectDir, h('br')) : null,
                        t.enabled === false
                          ? h('span', { style: { ...S.state, color: '#6b7280' } }, 'AI 不会调用该客户项目，也不再续期令牌')
                          : loginStatusText(t),
                        t.sharedWith && t.sharedWith.length > 0
                          ? h('div', { style: { marginTop: 6, color: '#b45309', fontSize: 12 } },
                              '⚠ 与「' + t.sharedWith.join('、') + '」解析到同一个工程目录，会话会互相覆盖；请给其中一个换工作区，或删掉工作区根上的 .sharedev')
                          : null,
                      ),
                    ),
                    h('div', { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
                      t.enabled === false
                        ? h('button', { type: 'button', style: S.btnLogin, disabled: busy, onClick: () => toggle(t) }, '恢复使用')
                        : h('button', { type: 'button', style: S.btnWarn, disabled: busy, onClick: () => toggle(t) }, '停止使用'),
                      t.enabled === false
                        ? null
                        : h('button', { type: 'button', style: S.btnLogin, onClick: () => startLogin(t) }, '授权登录'),
                      t.enabled === false
                        ? null
                        : h('button', { type: 'button', style: S.btnEdit, onClick: () => renew(t) }, '立即续期'),
                      h('button', { type: 'button', style: S.btnEdit, onClick: () => edit(t) }, '编辑'),
                      h('button', { type: 'button', style: S.btn, onClick: () => remove(t.name) }, '删除'),
                    ),
                  ),
                  login && login.tenant === t.name && (login.url || login.error || login.done)
                    ? h('div', { style: S.loginBox },
                        login.done
                          ? h('div', { style: { color: '#15803d', fontWeight: 600 } }, '✅ 授权成功，已写入工作区会话。')
                          : login.error
                            ? h('div', { style: { color: '#dc2626' } }, '授权失败：' + login.error)
                            : h('div', null,
                                h('div', null, '在浏览器打开：', h('a', { href: login.url, target: '_blank', rel: 'noreferrer', style: S.link }, login.url)),
                                h('div', null, '设备验证码：', h('span', { style: S.code }, login.code)),
                                h('div', { style: S.hint }, '页面地址必须是 open.fxiaoke.com；授权后本页会自动刷新为「已登录」。'),
                              ),
                      )
                    : null,
                )),
            h('form', { style: S.form, onSubmit: save },
              h('div', null,
                h('label', { style: S.label }, '客户项目名（唯一标识）*'),
                h('input', { style: S.input, value: name, onChange: (e) => setName(e.target.value), placeholder: '例如：我的客户-沙盒' }),
                h('label', { style: S.label }, '环境（可选，建议填）'),
                h('input', { style: S.input, value: env, onChange: (e) => setEnv(e.target.value), placeholder: '例如：正式 / 沙盒' }),
                h('div', { style: S.hint }, '同一客户的正式与沙盒各建一条、打上不同环境标签；之后对 AI 说「查沙盒」就能直接命中，不用记项目名。'),
                h('label', { style: S.label }, '企业 EA *'),
                h('input', { style: S.input, value: ea, onChange: (e) => setEa(e.target.value), placeholder: '例如：123456_sandbox' }),
                h('div', { style: S.hint }, '企业后台「系统管理 → 管理首页」顶部「企业账号」即企业 EA。'),
                h('label', { style: S.label }, 'SaaS 域名 *'),
                h('input', { style: S.input, value: domain, onChange: (e) => setDomain(e.target.value), placeholder: '例如：https://www.fxiaoke.com' }),
                h('div', { style: S.hint }, '必须带 https:// 前缀；授权页地址会由它自动推导。'),
                h('label', { style: S.label }, 'ShareDev 工作区目录（可选）'),
                h('input', { style: S.input, value: workspace, onChange: (e) => setWorkspace(e.target.value), placeholder: '留空则自动分配到插件数据目录' }),
                h('div', { style: S.hint }, '一个工作区可以同时放多个客户：每个客户各占 <工作区>/<企业EA> 子目录、各自持有登录会话，互不覆盖。'),
              ),
              h('div', { style: { display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 } },
                h('button', {
                  type: 'submit', disabled: busy,
                  style: { ...S.save, opacity: busy ? 0.5 : 1, cursor: busy ? 'not-allowed' : 'pointer' },
                }, '保存'),
                msg ? h('span', { style: isErr ? S.err : S.ok }, msg) : null,
              ),
            ),
            ),
          )
        }

        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID, inject: () => ({}) }, TenantPage))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 100, label: () => '纷享销客' }, FxiaokeIcon))
      },
    }
  },
})
