import React, { useEffect, useState } from 'react'
import '../styles/store.css'

const SUPABASE_URL = 'https://skojixiydcjcjdduspke.supabase.co'
const SUPABASE_KEY = 'sb_publishable_mQZTkS-KUpX8BfxpvpKfyA_Z3VXuAaK'

export default function GameStoreAdmin() {
  const [email, setEmail] = useState('visionquestion@outlook.com')
  const [password, setPassword] = useState('')
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('aerifvx_store_session') || 'null') } catch { return null }
  })
  const [orders, setOrders] = useState([])
  const [licenses, setLicenses] = useState([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  async function callAdmin(payload, activeSession = session) {
    const response = await fetch(`${SUPABASE_URL}/functions/v1/store-admin`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${activeSession.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || '管理员请求失败')
    return data
  }

  async function login() {
    setBusy(true); setNotice('')
    try {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      })
      const data = await response.json()
      if (!response.ok || !data.access_token) throw new Error(data.msg || data.message || data.error_description || '登录失败')
      localStorage.setItem('aerifvx_store_session', JSON.stringify(data))
      setSession(data); setNotice('登录成功，正在读取待核验订单。')
    } catch (error) { setNotice(error.message) }
    finally { setBusy(false) }
  }

  async function loadOrders(activeSession = session) {
    if (!activeSession?.access_token) return
    setBusy(true)
    try {
      const data = await callAdmin({ action: 'list_pending' }, activeSession)
      setOrders(data.orders || [])
      const licenseResponse = await callAdmin({ action: 'list_licenses' }, activeSession)
      setLicenses(licenseResponse.licenses || [])
      setNotice(`已加载 ${(data.orders || []).length} 笔待核验订单。请先核对收款账户实际到账记录。`)
    } catch (error) { setNotice(error.message) }
    finally { setBusy(false) }
  }

  async function revokeLicense(license) {
    if (!window.confirm(`确定吊销授权 ${license.license_key} 吗？吊销后用户将无法继续使用。`)) return
    setBusy(true); setNotice('')
    try {
      await callAdmin({ action: 'revoke_license', license_id: license.id })
      setNotice('授权已吊销。')
      await loadOrders()
    } catch (error) { setNotice(error.message) }
    finally { setBusy(false) }
  }

  async function confirmPaid(order) {
    if (!window.confirm(`请确认你已在微信/支付宝账单中核实到账：¥${(order.amount_cents / 100).toFixed(2)}，订单 ${order.id}。确认后将立即发放授权密钥。`)) return
    setBusy(true); setNotice('')
    try {
      const data = await callAdmin({ action: 'confirm_paid', order_id: order.id })
      const result = data.result
      setNotice(`已核验并发卡。密钥：${result.license_key}；游戏：${result.game}；到期：${new Date(result.expires_at).toLocaleString()}`)
      await loadOrders()
    } catch (error) { setNotice(error.message) }
    finally { setBusy(false) }
  }

  useEffect(() => { if (session?.access_token) loadOrders(session) }, [])

  return <section className="section"><div className="container" style={{maxWidth: 900}}>
    <span className="index-no">AERIFVX / STORE ADMIN</span>
    <h1 className="display-m">商城订单审核</h1>
    <p className="muted">管理员账户：visionquestion@outlook.com。只有此邮箱完成验证并登录后才能访问管理操作。</p>
    {!session ? <div className="store-account">
      <label className="store-label" htmlFor="admin-email">管理员邮箱</label>
      <input id="admin-email" className="store-input" type="email" value={email} onChange={e => setEmail(e.target.value)} />
      <label className="store-label" htmlFor="admin-password">密码</label>
      <input id="admin-password" className="store-input" type="password" value={password} onChange={e => setPassword(e.target.value)} />
      <button className="btn btn--primary" disabled={busy || !password} onClick={login}>管理员登录</button>
    </div> : <div className="store-account">
      <div className="auth-actions"><button className="btn btn--ghost" disabled={busy} onClick={() => loadOrders()}>刷新订单</button><button className="btn btn--ghost" onClick={() => { localStorage.removeItem('aerifvx_store_session'); setSession(null); setOrders([]) }}>退出登录</button></div>
      <h3 style={{marginTop:'1.5rem'}}>待核验订单</h3>\n      {orders.length ? orders.map(order => <article key={order.id} style={{borderTop:'1px solid var(--line, #ddd)',padding:'1.2rem 0',display:'grid',gap:'.45rem'}}>
        <strong>{order.product_id} · {order.selected_game} · ¥{(order.amount_cents / 100).toFixed(2)}</strong>
        <small>客户：{order.customer_email}</small><small>订单：{order.id}</small><small>创建：{new Date(order.created_at).toLocaleString()}</small>
        <button className="btn btn--primary" disabled={busy} onClick={() => confirmPaid(order)}>核实到账并发放授权</button>
      </article>) : <p className="muted">当前没有待核验订单。</p>}
    </div>}
    {notice && <p className="store-message" role="status">{notice}</p>}
    <p className="store-note">安全提示：必须先在微信/支付宝商户或收款账单中确认真实到账。不要仅凭用户截图、邮件或口头说明发卡。每笔订单只能成功发卡一次。</p>
  </div></section>
}
