import React, { useEffect, useMemo, useState } from 'react'
import useSEO from '../hooks/useSEO'
import PageHead from '../components/PageHead'
import '../styles/store.css'

const SUPABASE_URL = 'https://skojixiydcjcjdduspke.supabase.co'
const SUPABASE_KEY = 'sb_publishable_mQZTkS-KUpX8BfxpvpKfyA_Z3VXuAaK'
const QR = {
  wechat: 'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/wechat-qr.png',
  alipay: 'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/alipay-qr.jpg'
}
const PRODUCTS = [
  { id: 'day', name: '天卡', price: 5, duration: '24 小时', games: ['原神', '绝区零', '和平精英'] },
  { id: 'week', name: '周卡', price: 25, duration: '7 天', games: ['三角洲', '异环', '白银之城'] },
  { id: 'month', name: '月卡', price: 45, duration: '30 天', games: ['原神', '绝区零', '和平精英', '三角洲', '异环', '白银之城'] }
]

export default function GameStore() {
  useSEO({ title: '游戏工具商城', description: 'AeRifvX 游戏效率工具独立商城，扫码支付，订单与授权统一管理。' })
  const [productId, setProductId] = useState('day')
  const [game, setGame] = useState('原神')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('aerifvx_store_session') || 'null') } catch { return null }
  })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [orders, setOrders] = useState([])
  const [licenses, setLicenses] = useState([])
  const [paymentMethod, setPaymentMethod] = useState('wechat')
  const [currentOrder, setCurrentOrder] = useState(null)
  const product = useMemo(() => PRODUCTS.find(p => p.id === productId) || PRODUCTS[0], [productId])

  useEffect(() => {
    if (!product.games.includes(game)) setGame(product.games[0])
  }, [productId])

  async function refreshAccount(activeSession = session) {
    if (!activeSession?.access_token) return
    const headers = { apikey: SUPABASE_KEY, Authorization: `Bearer ${activeSession.access_token}` }
    try {
      const [orderRes, licenseRes] = await Promise.all([
        fetch(`${SUPABASE_URL}/rest/v1/store_orders?select=id,product_id,selected_game,amount_cents,payment_status,created_at&order=created_at.desc`, { headers }),
        fetch(`${SUPABASE_URL}/rest/v1/store_licenses?select=id,game,license_key,status,expires_at&order=created_at.desc`, { headers })
      ])
      setOrders(orderRes.ok ? await orderRes.json() : [])
      setLicenses(licenseRes.ok ? await licenseRes.json() : [])
    } catch { setMessage('暂时无法刷新账户记录，请稍后重试。') }
  }

  useEffect(() => { refreshAccount() }, [session])

  async function authenticate(mode) {
    setBusy(true); setMessage('')
    try {
      const endpoint = mode === 'signup' ? 'signup' : 'token?grant_type=password'
      const response = await fetch(`${SUPABASE_URL}/auth/v1/${endpoint}`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.msg || data.message || data.error_description || '登录失败，请检查邮箱和密码。')
      if (!data.access_token) { setMessage('注册请求已提交。请先完成邮箱验证，再登录。'); return }
      localStorage.setItem('aerifvx_store_session', JSON.stringify(data))
      setSession(data); setMessage('登录成功。')
    } catch (error) { setMessage(error.message || '操作失败。') }
    finally { setBusy(false) }
  }

  async function createOrder() {
    if (!session?.access_token) { setMessage('请先登录或注册，再创建订单。'); return }
    setBusy(true); setMessage('')
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/create-store-order`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: product.id, selected_game: game })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || '订单创建失败。')
      const order = { id: data.order_id, product_id: product.id, selected_game: game, amount_cents: data.amount_cents, payment_status: 'pending', created_at: new Date().toISOString() }
      setCurrentOrder(order)
      setOrders(prev => [order, ...prev.filter(item => item.id !== order.id)])
      setMessage('订单已创建。请按页面金额扫码付款，并发送付款凭证等待人工核验。')
    } catch (error) { setMessage(error.message || '订单创建失败。') }
    finally { setBusy(false) }
  }

  function logout() {
    localStorage.removeItem('aerifvx_store_session')
    setSession(null); setOrders([]); setLicenses([]); setCurrentOrder(null)
    setMessage('已退出登录。')
  }

  const orderProduct = currentOrder ? (PRODUCTS.find(item => item.id === currentOrder.product_id) || product) : product
  const amount = currentOrder ? (currentOrder.amount_cents / 100).toFixed(2) : product.price.toFixed(2)
  const mailSubject = encodeURIComponent(`AeRifvX付款凭证 - ${currentOrder?.id || ''}`)
  const mailBody = encodeURIComponent(`订单号：${currentOrder?.id || ''}\\n套餐：${orderProduct.name}\\n游戏：${currentOrder?.selected_game || game}\\n金额：¥${amount}\\n支付方式：${paymentMethod === 'wechat' ? '微信支付' : '支付宝'}\\n\\n请在此邮件附上付款截图，并确保截图显示真实付款成功状态。`)

  return <>
    <PageHead eyebrow="AERIFVX GAME STORE" title="游戏工具商城" lede="独立商城 · 清晰定价 · 扫码支付 · 订单与授权统一管理" crumbs={[{ label: 'GAME STORE' }]} />
    <section className="section"><div className="container">
      <div className="store-intro">
        <div><span className="index-no">— 独立核心项目</span><h2 className="display-m">选择你的授权方案</h2><p className="muted">每份授权仅绑定一款游戏。月卡可从全部支持游戏中选择一款激活。</p></div>
        <div className="store-status"><span className="status-dot" /> 订单数据库已连接<br/><small>付款采用扫码收款与人工到账核验</small></div>
      </div>
      <div className="store-grid">
        {PRODUCTS.map((item, index) => <button key={item.id} type="button" className={`store-plan${productId === item.id ? ' selected' : ''}`} onClick={() => setProductId(item.id)}>
          <span className="plan-index">0{index + 1} / 授权方案</span><h3>{item.name}</h3>
          <div className="plan-price">¥{item.price}<small> / {item.duration}</small></div>
          <p>选择一款游戏进行授权</p><div className="plan-games">{item.games.map(name => <span key={name}>{name}</span>)}</div>
          <span className="plan-select">{productId === item.id ? '已选择方案 ✓' : '选择此方案 →'}</span>
        </button>)}
      </div>
      <div className="store-checkout">
        <div className="checkout-main">
          <span className="index-no">— CONFIGURE ORDER</span><h2 className="display-s">配置订单</h2>
          <label className="store-label">选择游戏（仅限一款）</label>
          <div className="game-options">{product.games.map(name => <button key={name} type="button" className={game === name ? 'active' : ''} onClick={() => setGame(name)}>{name}</button>)}</div>
          <div className="checkout-summary">
            <div><small>当前方案</small><strong>{product.name}</strong></div>
            <div><small>授权时长</small><strong>{product.duration}</strong></div>
            <div><small>应付金额</small><strong className="checkout-price">¥{product.price.toFixed(2)}</strong></div>
          </div>
          <div className="store-payment-methods"><span className="store-label">选择付款方式</span><div className="game-options">
            <button type="button" className={paymentMethod === 'wechat' ? 'active' : ''} onClick={() => setPaymentMethod('wechat')}>微信支付</button>
            <button type="button" className={paymentMethod === 'alipay' ? 'active' : ''} onClick={() => setPaymentMethod('alipay')}>支付宝</button>
          </div></div>
          <button className="btn btn--primary store-buy" type="button" disabled={busy || !session?.access_token} onClick={createOrder}>{busy ? '处理中…' : '创建待支付订单'}</button>
          <p className="store-note">创建订单后展示对应收款码。请按订单金额付款；静态个人收款码不支持网站自动到账通知，必须核实真实到账后才能发放密钥。</p>
          {currentOrder && <div className="store-qr-panel">
            <div className="store-qr-heading"><strong>{paymentMethod === 'wechat' ? '微信扫码支付' : '支付宝扫码支付'}</strong><b>¥{(currentOrder.amount_cents / 100).toFixed(2)}</b></div>
            <p>订单号：<code>{currentOrder.id}</code></p>
            <img src={QR[paymentMethod]} alt={paymentMethod === 'wechat' ? '微信收款码' : '支付宝收款码'} />
            <p className="store-note">请核对收款账户与金额后付款。完成后保留付款截图，并通过下方邮件提交订单号和凭证。</p>
            <div className="auth-actions">
              <button type="button" className="btn btn--ghost" onClick={() => navigator.clipboard?.writeText(currentOrder.id)}>复制订单号</button>
              <a className="btn btn--primary" href={`mailto:visionquestion@outlook.com?subject=${mailSubject}&body=${mailBody}`}>提交付款凭证</a>
            </div>
          </div>}
        </div>
        <aside className="store-account"><span className="index-no">— MEMBER CENTER</span><h3>账户与订单</h3>
          {session ? <>
            <p className="muted">{session.user?.email || '已登录账户'}</p><button className="btn btn--ghost" type="button" onClick={logout}>退出登录</button>
            <div className="order-list"><strong>最近订单</strong>
              {orders.length ? orders.map(item => <div className="order-row" key={item.id}><span>{PRODUCTS.find(p => p.id === item.product_id)?.name || item.product_id} · {item.selected_game}</span><small>{item.payment_status === 'paid' ? '已支付' : '待核验'}</small></div>) : <p className="muted">暂无订单</p>}
              <strong style={{marginTop:'1rem'}}>我的授权密钥</strong>
              {licenses.length ? licenses.map(item => <div className="license-row" key={item.id}><span>{item.game} · {item.status === 'active' ? '有效' : item.status}</span><code>{item.license_key}</code><small>到期：{new Date(item.expires_at).toLocaleString()}</small></div>) : <p className="muted">核实到账并发卡后，密钥将在此显示。</p>}
            </div>
          </> : <>
            <p className="muted">登录后可创建订单并查看自己的授权记录。</p>
            <label className="store-label" htmlFor="store-email">邮箱</label><input id="store-email" className="store-input" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email"/>
            <label className="store-label" htmlFor="store-password">密码</label><input id="store-password" className="store-input" type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="至少 6 位" autoComplete="current-password"/>
            <div className="auth-actions"><button className="btn btn--primary" type="button" disabled={busy || !email || !password} onClick={() => authenticate('login')}>登录</button><button className="btn btn--ghost" type="button" disabled={busy || !email || !password} onClick={() => authenticate('signup')}>注册</button></div>
          </>}
        </aside>
      </div>
      {message && <div className="store-message" role="status">{message}</div>}
    </div></section>
    <section className="section theme-light"><div className="container store-legal"><h2 className="display-s">使用与安全说明</h2>
      <p>本商城仅面向合法合规的游戏效率辅助、信息展示及设备性能优化工具，不提供作弊、绕过反作弊、盗号或破坏游戏安全机制的服务。</p>
      <p>静态收款码无法向网站发送可靠的自动到账回调。订单必须由管理员核实实际到账后，才能生成并发放28位唯一授权密钥。付款截图本身不等于到账确认。</p>
    </div></section>
  </>
}
