import React, { useEffect, useState } from 'react'
import '../styles/store.css'

const SUPABASE_URL = 'https://pgcveuohlpvygipzbqio.supabase.co'
const SUPABASE_KEY = 'sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const ADMIN_USERNAME = '202636915fuip'
const ADMIN_EMAIL = 'zhengqing634@gmail.com'

export default function GameStoreAdmin() {
  const [username, setUsername] = useState(ADMIN_USERNAME)
  const [password, setPassword] = useState('')
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('aerifvx_store_session') || 'null') } catch { return null }
  })
  const [orders, setOrders] = useState([])
  const [licenses, setLicenses] = useState([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [expiryDates, setExpiryDates] = useState({})

  async function callAdmin(payload, activeSession = session) {
    if (!activeSession?.access_token) throw new Error('登录状态已失效，请重新登录。')
    const response = await fetch(`${SUPABASE_URL}/functions/v1/store-admin`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${activeSession.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || '管理员请求失败')
    return data
  }

  async function register() {
    setBusy(true)
    setNotice('')
    try {
      if (username.trim() !== ADMIN_USERNAME) throw new Error('管理员账号不正确。')
      if (password.length < 8) throw new Error('请设置至少 8 位的管理员密码。')
      const response = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: ADMIN_EMAIL, password })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.msg || data.message || data.error_description || '管理员注册失败。')
      setPassword('')
      setNotice(data.access_token ? '管理员账户注册成功。' : '注册申请已提交，请打开管理员邮箱完成验证，再返回此处登录。')
    } catch (error) { setNotice(error.message || '注册失败。') }
    finally { setBusy(false) }
  }

  async function login() {
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: ADMIN_EMAIL, password })
      })
      const data = await response.json()
      if (!response.ok || !data.access_token) throw new Error((data.msg || data.message || data.error_description || '').toLowerCase().includes('invalid') ? '管理员账户尚未注册，或密码不正确。首次使用请点击“首次注册管理员”，注册并完成邮箱验证后再登录。' : (data.msg || data.message || data.error_description || '登录失败，请检查账号密码。'))
      if (data.user?.email?.toLowerCase() !== 'zhengqing634@gmail.com' || !data.user?.email_confirmed_at) {
        throw new Error('此页面仅允许已验证的 zhengqing634@gmail.com 管理员账户登录。')
      }
      localStorage.setItem('aerifvx_store_session', JSON.stringify(data))
      setSession(data)
      setPassword('')
      await loadOrders(data)
    } catch (error) {
      setNotice(error.message || '登录失败。')
    } finally {
      setBusy(false)
    }
  }

  async function loadOrders(activeSession = session) {
    if (!activeSession?.access_token) return
    setBusy(true)
    try {
      const [orderData, licenseData] = await Promise.all([
        callAdmin({ action: 'list_pending' }, activeSession),
        callAdmin({ action: 'list_licenses' }, activeSession)
      ])
      setOrders(orderData.orders || [])
      setLicenses(licenseData.licenses || [])
      setNotice(`已加载 ${(orderData.orders || []).length} 笔待核验订单。`)
    } catch (error) {
      setNotice(error.message || '读取订单失败。')
      if (/管理员|登录|验证|expired|JWT/i.test(error.message || '')) {
        localStorage.removeItem('aerifvx_store_session')
        setSession(null)
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmPaid(order) {
    const variableExpiry = ['zzz_season', 'genshin_season', 'yihuan_version', 'silvercity_version'].includes(order.product_id)
    const expiryDate = expiryDates[order.id] || ''
    if (variableExpiry && !expiryDate) { setNotice('请先填写该赛季 / 版本的实际结束日期。'); return }
    const expiresAt = variableExpiry ? new Date(`${expiryDate}T23:59:59`).toISOString() : null
    const amount = (order.amount_cents / 100).toFixed(2)
    if (!window.confirm(`请先在微信/支付宝账单中核实真实到账。确认到账 ¥${amount}（订单 ${order.id}）后，系统将立即发放授权密钥。继续？`)) return
    setBusy(true)
    setNotice('')
    try {
      const data = await callAdmin({ action: 'confirm_paid', order_id: order.id, ...(expiresAt ? { expires_at: expiresAt } : {}) })
      const result = data.result
      setNotice(`已核验并发卡。密钥：${result.license_key}；游戏：${result.game}；到期：${new Date(result.expires_at).toLocaleString()}`)
      const [orderData, licenseData] = await Promise.all([
        callAdmin({ action: 'list_pending' }),
        callAdmin({ action: 'list_licenses' })
      ])
      setOrders(orderData.orders || [])
      setLicenses(licenseData.licenses || [])
    } catch (error) {
      setNotice(error.message || '发卡失败。')
    } finally {
      setBusy(false)
    }
  }

  async function rejectPayment(order) {
    if (!window.confirm(`确定拒绝订单 ${order.id} 吗？用户端将显示“被AeRifvX拒绝”。`)) return
    setBusy(true)
    setNotice('')
    try {
      await callAdmin({ action: 'reject_payment', order_id: order.id })
      setNotice('已拒绝该笔付款审核。')
      await loadOrders()
    } catch (error) {
      setNotice(error.message || '拒绝操作失败。')
    } finally {
      setBusy(false)
    }
  }

  async function revokeLicense(license) {
    if (!window.confirm(`确定吊销 ${license.license_key} 吗？吊销后该授权将无法继续使用。`)) return
    setBusy(true)
    setNotice('')
    try {
      await callAdmin({ action: 'revoke_license', license_id: license.id })
      setLicenses(items => items.map(item => item.id === license.id ? { ...item, status: 'revoked' } : item))
      setNotice('授权已吊销。')
    } catch (error) {
      setNotice(error.message || '吊销失败。')
    } finally {
      setBusy(false)
    }
  }

  function logout() {
    localStorage.removeItem('aerifvx_store_session')
    setSession(null)
    setOrders([])
    setLicenses([])
    setPassword('')
    setNotice('已退出管理员账户。')
  }

  useEffect(() => {
    if (session?.access_token) loadOrders(session)
  }, [])

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: 900 }}>
        <span className="index-no">AERIFVX / STORE ADMIN</span>
        <h1 className="display-m">商城订单审核</h1>
        <p className="muted">管理员账户：zhengqing634@gmail.com。请核验微信 / 支付宝交易订单号及真实到账后，再通过或拒绝。</p>

        {!session ? (
          <div className="store-account">
            <label className="store-label" htmlFor="admin-username">管理员账号</label>
            <input id="admin-username" className="store-input" type="text" value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" />
            <label className="store-label" htmlFor="admin-password">密码</label>
            <input id="admin-password" className="store-input" type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" />
            <div className="auth-actions">
              <button className="btn btn--primary" disabled={busy || !password || username.trim() !== ADMIN_USERNAME} onClick={login}>{busy ? '处理中…' : '管理员登录'}</button>
              <button className="btn btn--ghost" disabled={busy || !password || username.trim() !== ADMIN_USERNAME} onClick={register}>首次注册管理员</button>
            </div>
            <p className="store-note">首次注册仍通过绑定邮箱 zhengqing634@gmail.com 接收验证邮件；注册时自行设置新密码。日常登录只需输入管理员账号 202636915fuip 和密码。密码由 Supabase Auth 安全哈希保存，不写入网页源码。</p>
          </div>
        ) : (
          <div className="store-account">
            <div className="auth-actions">
              <button className="btn btn--ghost" disabled={busy} onClick={() => loadOrders()}>刷新订单</button>
              <button className="btn btn--ghost" disabled={busy} onClick={logout}>退出登录</button>
            </div>

            <h3 style={{ marginTop: '1.5rem' }}>待核验订单</h3>
            {orders.length ? orders.map(order => (
              <article key={order.id} style={{ borderTop: '1px solid var(--hairline)', padding: '1.2rem 0', display: 'grid', gap: '.45rem' }}>
                <strong>{order.product_id} · {order.selected_game} · ¥{(order.amount_cents / 100).toFixed(2)}</strong>
                <small>客户：{order.customer_email}</small>
                <small>订单：{order.id}</small>
                <small>创建：{new Date(order.created_at).toLocaleString()}</small>
                <small>支付方式：{order.payment_method === 'alipay' ? '支付宝' : '微信支付'}</small>
                <small>支付工具订单号：{order.payment_reference || '用户尚未提交'}</small>
                <small>审核状态：{order.payment_review_status === 'pending' ? '审核中' : order.payment_review_status === 'rejected' ? '已拒绝' : order.payment_review_status === 'approved' ? '已通过' : '等待用户确认付款'}</small>
                {order.payment_review_status === 'pending' ? (
                  <>
                    {['zzz_season', 'genshin_season', 'yihuan_version', 'silvercity_version'].includes(order.product_id) && (
                      <label className="store-label" style={{ display: 'grid', gap: '.45rem', maxWidth: 320 }}>
                        赛季 / 版本实际结束日期（必填）
                        <input className="store-input" type="date" min={new Date().toISOString().slice(0, 10)} value={expiryDates[order.id] || ''} onChange={event => setExpiryDates(items => ({ ...items, [order.id]: event.target.value }))} />
                        <small>授权将于所选日期 23:59:59 到期；请以官方实际结束日期为准。</small>
                      </label>
                    )}
                    <div className="admin-review-actions">
                      <button className="btn btn--primary" disabled={busy || (['zzz_season', 'genshin_season', 'yihuan_version', 'silvercity_version'].includes(order.product_id) && !expiryDates[order.id])} onClick={() => confirmPaid(order)}>审核通过并自动发卡</button>
                      <button className="btn btn--ghost admin-reject-button" disabled={busy} onClick={() => rejectPayment(order)}>拒绝付款</button>
                    </div>
                  </>
                ) : order.payment_review_status === 'rejected' ? (
                  <div className="admin-review-result is-rejected">该订单已拒绝，用户端显示：被AeRifvX拒绝</div>
                ) : order.payment_review_status === 'approved' ? (
                  <div className="admin-review-result is-approved">审核通过，已自动发卡</div>
                ) : <div className="admin-review-result">等待用户提交支付工具订单号</div>}
              </article>
            )) : <p className="muted">当前没有待核验订单。</p>}

            <h3 style={{ marginTop: '2rem' }}>已发放授权</h3>
            {licenses.length ? licenses.map(license => (
              <article key={license.id} style={{ borderTop: '1px solid var(--hairline)', padding: '1rem 0', display: 'grid', gap: '.4rem' }}>
                <strong>{license.game} · {license.status}</strong>
                <small>客户：{license.customer_email}</small>
                <code style={{ overflowWrap: 'anywhere' }}>{license.license_key}</code>
                <small>到期：{new Date(license.expires_at).toLocaleString()}</small>
                {license.status === 'active' && <button className="btn btn--ghost" disabled={busy} onClick={() => revokeLicense(license)}>吊销授权</button>}
              </article>
            )) : <p className="muted">暂无授权记录。</p>}
          </div>
        )}

        {notice && <p className="store-message" role="status">{notice}</p>}
        <p className="store-note">安全要求：支付工具订单号仅用于辅助检索，必须在微信 / 支付宝账单中核实真实到账。通过审核后系统自动发卡；每笔订单仅能成功发卡一次。</p>
      </div>
    </section>
  )
}
