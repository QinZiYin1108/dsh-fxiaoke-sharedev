window.__ModuleLoader__.load({
  id: 'dsh-fxiaoke-sharedev',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useState, useRef, useCallback } = React

    const PANEL_ID = 'fxiaoke'
    const API = '/api/fxiaoke/tenants'
    const LOGIN_API = '/api/fxiaoke/login'
    const STATUS_API = '/api/fxiaoke/login-status'
    const REFRESH_API = '/api/fxiaoke/refresh'
    const TOGGLE_API = '/api/fxiaoke/tenant-toggle'

    const EMPTY_FORM = { name: '', env: '', ea: '', domain: '', workspace: '' }

    const S = {
      // 面板本身是 flex 列容器（overflow hidden），内容变长后必须有自个子滚动区，否则会被裁掉看不到底部内容。
      scroll: { flex: '1 1 0%', minHeight: 0, height: '100%', overflowY: 'auto', overflowX: 'hidden', boxSizing: 'border-box' },
      page: { padding: '32px 40px', maxWidth: 760, margin: '0 auto', fontFamily: 'system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif' },
      head: { display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, margin: '0 0 6px' },
      h1: { fontSize: 22, fontWeight: 600, margin: 0, color: 'var(--dsh-fg, #1f2328)' },
      sub: { color: 'var(--dsh-fg-secondary, #8a8f98)', fontSize: 13, margin: '10px 0 22px', lineHeight: 1.6 },
      card: { border: '1px solid var(--dsh-border, #e5e7eb)', borderRadius: 10, padding: 16, marginBottom: 12, background: 'var(--dsh-bg-card, #fff)' },
      row: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
      name: { fontWeight: 600, fontSize: 15 },
      meta: { color: 'var(--dsh-fg-secondary, #6b7280)', fontSize: 13, marginTop: 6, lineHeight: 1.7 },
      btn: { border: '1px solid var(--dsh-border, #e5e7eb)', background: 'var(--dsh-bg-card, #fff)', color: '#dc2626', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 },
      btnEdit: { border: '1px solid #dbeafe', background: '#fff', color: '#2563eb', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 },
      btnLogin: { border: '1px solid #bbf7d0', background: '#fff', color: '#15803d', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 },
      btnWarn: { border: '1px solid #fde68a', background: '#fff', color: '#b45309', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 },
      btnDanger: { border: '1px solid #fecaca', background: '#fef2f2', color: '#b91c1c', borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 12 },
      primary: { background: '#2563eb', color: '#fff', border: 'none', borderRadius: 8, padding: '8px 14px', fontSize: 13, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap' },
      cancel: { border: '1px solid var(--dsh-border, #e5e7eb)', background: 'transparent', color: 'var(--dsh-fg-secondary, #6b7280)', borderRadius: 8, padding: '8px 14px', fontSize: 13, cursor: 'pointer' },
      label: { display: 'block', fontSize: 12, color: 'var(--dsh-fg-secondary, #6b7280)', margin: '14px 0 4px' },
      labelFirst: { display: 'block', fontSize: 12, color: 'var(--dsh-fg-secondary, #6b7280)', margin: '10px 0 4px' },
      input: { width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: '1px solid var(--dsh-border-strong, #d1d5db)', borderRadius: 6, fontSize: 14, background: 'var(--dsh-bg-card, #fff)', color: 'var(--dsh-fg, #1f2328)' },
      hint: { fontSize: 12, color: 'var(--dsh-fg-secondary, #8a8f98)', marginTop: 4, lineHeight: 1.6 },
      ok: { marginTop: 10, fontSize: 13, color: '#16a34a' },
      err: { marginTop: 10, fontSize: 13, color: '#dc2626' },
      empty: { color: 'var(--dsh-fg-secondary, #8a8f98)', fontSize: 14, padding: '8px 0 12px' },
      loginBox: { marginTop: 12, border: '1px dashed #bbf7d0', borderRadius: 8, padding: '10px 12px', background: '#f6fef9', fontSize: 13, lineHeight: 1.8 },
      code: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 15, fontWeight: 600, letterSpacing: 1, color: '#15803d' },
      link: { color: '#2563eb', wordBreak: 'break-all' },
      state: { fontSize: 12, marginLeft: 6 },
      badgeOff: { display: 'inline-block', marginLeft: 8, padding: '1px 8px', borderRadius: 999, background: '#f3f4f6', color: '#6b7280', fontSize: 12, fontWeight: 500, verticalAlign: 'middle' },
      badgeOn: { display: 'inline-block', marginLeft: 8, padding: '1px 8px', borderRadius: 999, background: '#ecfdf5', color: '#15803d', fontSize: 12, fontWeight: 500, verticalAlign: 'middle' },
      badgeEnv: { display: 'inline-block', marginLeft: 8, padding: '1px 8px', borderRadius: 999, background: '#eef2ff', color: '#4338ca', fontSize: 12, fontWeight: 500, verticalAlign: 'middle' },
      // 弹层：覆盖整窗、自己滚动，窗口矮时表单也不会被裁掉。
      overlay: { position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(15,23,42,0.38)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '7vh 16px 24px', boxSizing: 'border-box', overflowY: 'auto' },
      modal: { width: '100%', maxWidth: 560, background: 'var(--dsh-bg-card, #fff)', borderRadius: 12, border: '1px solid var(--dsh-border, #e5e7eb)', boxShadow: '0 24px 60px rgba(15,23,42,0.28)', display: 'flex', flexDirection: 'column', maxHeight: '86vh', boxSizing: 'border-box' },
      modalHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 20px', borderBottom: '1px solid var(--dsh-border, #e5e7eb)' },
      modalTitle: { fontSize: 16, fontWeight: 600, margin: 0 },
      modalBody: { padding: '2px 20px 6px', overflowY: 'auto', flex: '1 1 auto', minHeight: 0 },
      modalFoot: { display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, padding: '14px 20px', borderTop: '1px solid var(--dsh-border, #e5e7eb)' },
      modalErr: { flex: '1 1 auto', fontSize: 13, color: '#dc2626' },
      x: { border: 'none', background: 'transparent', fontSize: 20, cursor: 'pointer', color: 'var(--dsh-fg-secondary, #8a8f98)', lineHeight: 1, padding: '0 4px' },
      // 卡片右上角只留一个「⋯」按钮，全部操作收进下拉菜单。
      dots: { border: '1px solid var(--dsh-border, #e5e7eb)', background: 'var(--dsh-bg-card, #fff)', color: 'var(--dsh-fg-secondary, #6b7280)', borderRadius: 8, width: 28, height: 28, lineHeight: 1, fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 },
      dotsOpen: { border: '1px solid #2563eb', background: '#eff6ff', color: '#2563eb', borderRadius: 8, width: 28, height: 28, lineHeight: 1, fontSize: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 },
      menu: { position: 'fixed', zIndex: 1000, minWidth: 176, maxHeight: '60vh', overflowY: 'auto', background: 'var(--dsh-bg-card, #fff)', border: '1px solid var(--dsh-border, #e5e7eb)', borderRadius: 10, boxShadow: '0 12px 30px rgba(15,23,42,0.16)', padding: 6, display: 'flex', flexDirection: 'column', gap: 2 },
      menuItem: { display: 'block', width: '100%', boxSizing: 'border-box', textAlign: 'left', border: 'none', background: 'transparent', color: 'var(--dsh-fg, #1f2328)', borderRadius: 6, padding: '8px 10px', fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' },
      menuDanger: { display: 'block', width: '100%', boxSizing: 'border-box', textAlign: 'left', border: 'none', background: 'transparent', color: '#dc2626', borderRadius: 6, padding: '8px 10px', fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap' },
      menuSep: { height: 1, background: 'var(--dsh-border, #e5e7eb)', margin: '5px 4px' },
      menuHint: { padding: '4px 10px 6px', fontSize: 12, color: 'var(--dsh-fg-secondary, #8a8f98)' },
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
          const [msg, setMsg] = useState('')
          const [isErr, setIsErr] = useState(false)
          const [busy, setBusy] = useState(false)
          const [sessions, setSessions] = useState({})
          const [login, setLogin] = useState(null)
          // 表单改成弹层：列表只负责展示，新建/编辑都在弹层里完成。
          const [editor, setEditor] = useState(null)   // { mode: 'create' | 'edit', original: string|null }
          const [form, setForm] = useState(EMPTY_FORM)
          const [formErr, setFormErr] = useState('')
          const [confirmDelete, setConfirmDelete] = useState(null)
          // 每张卡片的操作都收在一个下拉里，menuFor 记录当前展开的是哪条。
          const [menuFor, setMenuFor] = useState(null)
          const [menuPos, setMenuPos] = useState({ top: 0, left: 0, anchorTop: 0 })
          const menuRef = useRef(null)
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

          // 弹层或下拉菜单打开时按 Esc 关闭。
          useEffect(() => {
            if (!editor && !menuFor) return undefined
            const onKey = (e) => {
              if (e.key !== 'Escape') return
              setEditor(null)
              setMenuFor(null)
            }
            window.addEventListener('keydown', onKey)
            return () => window.removeEventListener('keydown', onKey)
          }, [editor, menuFor])

          // 菜单是 fixed 定位：打开后量一次，超出视口就往上顶，避免被底部裁掉。
          useEffect(() => {
            if (!menuFor) return undefined
            const el = menuRef.current
            if (el) {
              const r = el.getBoundingClientRect()
              const maxBottom = window.innerHeight - 8
              if (r.bottom > maxBottom) {
                // 下方放不下就整体翻到按钮上方，而不是硬压进来盖住按钮。
                setMenuPos((prev) => Object.assign({}, prev, { top: Math.max(8, prev.anchorTop - r.height - 6) }))
              }
            }
            const close = () => setMenuFor(null)
            window.addEventListener('scroll', close, true)
            window.addEventListener('resize', close)
            return () => {
              window.removeEventListener('scroll', close, true)
              window.removeEventListener('resize', close)
            }
          }, [menuFor])

          // 点菜单以外的任何地方收起菜单（用 mousedown 抢在按钮 click 之前）。
          useEffect(() => {
            if (!menuFor) return undefined
            const onDown = (e) => {
              const inside = e.target && e.target.closest && e.target.closest('[data-fx-menu]')
              if (!inside) setMenuFor(null)
            }
            document.addEventListener('mousedown', onDown)
            return () => document.removeEventListener('mousedown', onDown)
          }, [menuFor])

          const persist = (next, okText, onSuccess) => {
            setBusy(true)
            requestTenants({ method: 'POST', body: JSON.stringify({ tenants: next }) }).then((list) => {
              setTenants(list)
              loadSessions(list)
              feedback(okText, false)
              if (onSuccess) onSuccess()
            }, (e) => feedback('保存失败：' + e.message, true)).then(() => setBusy(false))
          }

          const openCreate = () => {
            setForm(EMPTY_FORM)
            setFormErr('')
            setEditor({ mode: 'create', original: null })
          }

          const openEdit = (t) => {
            setForm({ name: t.name || '', env: t.env || '', ea: t.ea || '', domain: t.domain || '', workspace: t.workspace || '' })
            setFormErr('')
            setEditor({ mode: 'edit', original: t.name })
          }

          const setField = (key) => (e) => setForm((prev) => Object.assign({}, prev, { [key]: (e.target && e.target.value) || '' }))

          const submitForm = (ev) => {
            ev && ev.preventDefault()
            const name = form.name.trim()
            if (!name) { setFormErr('请填写客户项目名'); return }
            if (!form.ea.trim()) { setFormErr('请填写企业 EA'); return }
            if (!form.domain.trim()) { setFormErr('请填写 SaaS 域名'); return }
            const renamed = editor && editor.mode === 'edit' && editor.original && editor.original !== name
            if (editor && editor.mode === 'create' || renamed) {
              if (tenants.some((t) => t.name === name)) { setFormErr('已存在同名客户项目「' + name + '」，请换个名字'); return }
            }
            const tenant = { name, env: form.env.trim(), ea: form.ea.trim(), domain: form.domain.trim(), workspace: form.workspace.trim() }
            const next = tenants.map((t) => ({ name: t.name, env: t.env, ea: t.ea, domain: t.domain, workspace: t.workspace, enabled: t.enabled !== false }))
            const target = editor && editor.mode === 'edit' ? editor.original : name
            const idx = next.findIndex((t) => t.name === target)
            // 编辑已停用的客户时保留"已停止使用"状态，不要因为改了个域名就把它重新启用。
            if (idx >= 0) next[idx] = Object.assign({}, tenant, { enabled: next[idx].enabled })
            else next.push(tenant)
            setBusy(true)
            requestTenants({ method: 'POST', body: JSON.stringify({ tenants: next }) }).then((list) => {
              setTenants(list)
              loadSessions(list)
              setEditor(null)
              setFormErr('')
              feedback('已保存「' + name + '」', false)
            }, (e) => setFormErr('保存失败：' + e.message)).then(() => setBusy(false))
          }

          const remove = (n) => {
            setConfirmDelete(null)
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

          const renderMenu = (t, off) => {
            const item = (label, onClick, extra) => h('button', {
              type: 'button', role: 'menuitem', style: extra ? extra : S.menuItem,
              onClick: (e) => { e.stopPropagation(); onClick() },
              onMouseEnter: (e) => { e.currentTarget.style.background = (extra ? '#fef2f2' : 'var(--dsh-bg-subtle, #f3f4f6)') },
              onMouseLeave: (e) => { e.currentTarget.style.background = 'transparent' },
            }, label)
            const close = () => setMenuFor(null)
            const items = [
              item('编辑', () => { close(); openEdit(t) }),
              off ? null : item('授权登录', () => { close(); startLogin(t) }),
              off ? null : item('立即续期', () => { close(); renew(t) }),
              off ? null : h('div', { key: 'sep1', style: S.menuSep }),
              off
                ? item('恢复使用', () => { close(); toggle(t) })
                : item('停止使用', () => { close(); toggle(t) }),
              h('div', { key: 'sep2', style: S.menuSep }),
              confirmDelete === t.name
                ? item('确认删除？', () => { close(); remove(t.name) }, S.menuDanger)
                : item('删除', () => setConfirmDelete(t.name), S.menuDanger),
              confirmDelete === t.name ? item('取消删除', () => setConfirmDelete(null)) : null,
            ]
            return h('div', {
              ref: menuRef,
              style: Object.assign({}, S.menu, { top: menuPos.top, left: menuPos.left }),
              role: 'menu',
              'data-fx-menu': '1',
              onClick: (e) => e.stopPropagation(),
            },
              confirmDelete === t.name ? h('div', { style: S.menuHint }, '删除后只移除清单条目，磁盘上的工程保留') : null,
              items.filter(Boolean),
            )
          }
          const renderModal = () => {
            if (!editor) return null
            const editing = editor.mode === 'edit'
            const field = (key, label, placeholder, hintText, first) =>
              h('div', null,
                h('label', { style: first ? S.labelFirst : S.label }, label),
                h('input', { style: S.input, value: form[key], onChange: setField(key), placeholder }),
                hintText ? h('div', { style: S.hint }, hintText) : null,
              )
            return h('div', {
              style: S.overlay,
              onMouseDown: (e) => { if (e.target === e.currentTarget) setEditor(null) },
            },
              h('form', { style: S.modal, onSubmit: submitForm },
                h('div', { style: S.modalHead },
                  h('h2', { style: S.modalTitle }, editing ? '编辑客户项目' : '新建客户项目'),
                  h('button', { type: 'button', style: S.x, onClick: () => setEditor(null), title: '关闭' }, '×'),
                ),
                h('div', { style: S.modalBody },
                  field('name', '客户项目名（唯一标识）*', '例如：我的客户-沙盒', editing ? '改名后原客户项目的配置会整体迁移到新名字下。' : null, true),
                  field('env', '环境（可选，建议填）', '例如：正式 / 沙盒', '同一客户的正式与沙盒各建一条、打上不同环境标签；之后对 AI 说「查沙盒」就能直接命中。'),
                  field('ea', '企业 EA *', '例如：123456_sandbox', '企业后台「系统管理 → 管理首页」顶部「企业账号」即企业 EA。'),
                  field('domain', 'SaaS 域名 *', '例如：https://www.fxiaoke.com', '必须带 https:// 前缀；授权页地址会由它自动推导。'),
                  field('workspace', 'ShareDev 工作区目录（可选）', '留空则自动分配到插件数据目录', '一个工作区可以同时放多个客户：每个客户各占 <工作区>/<企业EA> 子目录、各自持有登录会话，互不覆盖。'),
                ),
                h('div', { style: S.modalFoot },
                  formErr ? h('div', { style: S.modalErr }, formErr) : h('div', { style: S.modalErr }),
                  h('button', { type: 'button', style: S.cancel, onClick: () => setEditor(null) }, '取消'),
                  h('button', {
                    type: 'submit', disabled: busy,
                    style: Object.assign({}, S.primary, { opacity: busy ? 0.6 : 1, cursor: busy ? 'not-allowed' : 'pointer' }),
                  }, busy ? '保存中…' : '保存'),
                ),
              ),
            )
          }

          const card = (t) => {
            const off = t.enabled === false
            const menuOpen = menuFor === t.name
            const base = off ? Object.assign({}, S.card, { opacity: 0.72, background: 'var(--dsh-bg-subtle, #fafafa)' }) : S.card
            return h('div', { key: t.name, style: Object.assign({}, base, { position: 'relative' }) },
              h('div', { style: S.row },
                h('div', null,
                  h('div', { style: S.name },
                    t.name,
                    t.env ? h('span', { style: S.badgeEnv }, t.env) : null,
                    h('span', { style: off ? S.badgeOff : S.badgeOn }, off ? '已停止使用' : '使用中'),
                  ),
                  h('div', { style: S.meta },
                    'EA：' + (t.ea || '—'), h('br'),
                    '域名：' + (t.domain || '—'), h('br'),
                    '工作区：' + (t.workspace || '—'), h('br'),
                    t.projectDir ? h('span', null, '工程目录：' + t.projectDir, h('br')) : null,
                    off
                      ? h('span', { style: { ...S.state, color: '#6b7280' } }, 'AI 不会调用该客户项目，也不再续期令牌')
                      : loginStatusText(t),
                    t.sharedWith && t.sharedWith.length > 0
                      ? h('div', { style: { marginTop: 6, color: '#b45309', fontSize: 12 } },
                          '⚠ 与「' + t.sharedWith.join('、') + '」解析到同一个工程目录，会话会互相覆盖；请给其中一个换工作区，或删掉工作区根上的 .sharedev')
                      : null,
                  ),
                ),
                h('div', { style: { position: 'relative', flex: '0 0 auto' }, 'data-fx-menu': '1' },
                  h('button', {
                    type: 'button',
                    style: menuOpen ? S.dotsOpen : S.dots,
                    title: '操作',
                    'aria-haspopup': 'menu',
                    'aria-expanded': menuOpen ? 'true' : 'false',
                    onClick: (e) => {
                      setConfirmDelete(null)
                      if (menuOpen) { setMenuFor(null); return }
                      const r = e.currentTarget.getBoundingClientRect()
                      setMenuPos({ top: r.bottom + 6, left: Math.max(8, r.right - 176), anchorTop: r.top })
                      setMenuFor(t.name)
                    },
                  }, '⋯'),
                  menuOpen ? renderMenu(t, off) : null,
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
            )
          }

          return h('div', { style: S.scroll },
            h('div', { style: S.page },
              h('div', { style: S.head },
                h('h1', { style: S.h1 }, '纷享销客客户项目'),
                h('button', { type: 'button', style: S.primary, onClick: openCreate }, '＋ 新建客户项目'),
              ),
              h('p', { style: S.sub }, '每条记录对应一个客户企业的 EA 与 SaaS 域名；点「授权登录」完成一次设备授权后，AI 工具即可对该客户项目执行 ShareDev 的查看、新建与编辑操作。同一客户的正式与沙盒请各建一条并填上环境标签（正式 / 沙盒），之后对 AI 说「查沙盒」即可命中对应环境。暂时不用时点「停止使用」，配置与登录态都会保留，随时可恢复。'),
              msg ? h('div', { style: isErr ? S.err : S.ok }, msg) : null,
              loaded && tenants.length === 0
                ? h('div', { style: S.empty }, '尚未配置任何客户项目，点右上角「＋ 新建客户项目」开始。')
                : tenants.map(card),
              renderModal(),
            ),
          )
        }

        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID, inject: () => ({}) }, TenantPage))
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL_ID, order: 100, label: () => '纷享销客' }, FxiaokeIcon))
      },
    }
  },
})
