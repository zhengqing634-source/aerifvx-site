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
const ORDER_STORAGE_KEY = 'aerifvx_guest_store_order'

export default function GameStore() {
  useSEO({ title: '游戏工具商城', description: 'AeRifvX 游戏效率工具独立商城，免登录下单，扫码支付，订单与授权统一管理。' })
  const [productId, setProductId] = useState('day')
  const [game, setGame] = useState('原神')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('wechat')
  const [currentOrder, setCurrentOrder] = useState(() => {
    try { return JSON.parse(localStorage.getItem(ORDER_STORAGE_KEY) || 'null') } catch { return null }
  })
  const product = useMemo(() => PRODUCTS.find(p => p.id === productId) || PRODUCTS[0], [productId])

  useEffect(() => {
    if (!product.games.includes(game)) setGame(product.games[0])
  }, [productId])

  async function createOrder() {
    if (!email.trim()) { setMessage('请填写邮箱，用于订单查询和授权信息联系。'); return }
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/create-store-order`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: product.id, selected_game: game, email: email.trim() })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || '订单创建失败。')
      const order = {
        id: data.order_id,
        guest_token: data.guest_token,
        email: email.trim(),
        product_id: product.id,
        selected_game: game,
        amount_cents: data.amount_cents,
        payment_status: 'pending',
        created_at: new Date().toISOString(),
        license: null
      }
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(order))
      setCurrentOrder(order)
      setMessage('订单已创建。请按订单金额扫码付款；到账核实后即可查询授权密钥。')
    } catch (error) { setMessage(error.message || '订单创建失败。') }
    finally { setBusy(false) }
  }

  async function refreshOrder() {
    if (!currentOrder?.id || !currentOrder?.guest_token) return
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/create-store-order`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lookup', order_id: currentOrder.id, guest_token: currentOrder.guest_token })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || '订单查询失败。')
      const updated = { ...currentOrder, ...data.order, license: data.license || null }
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(updated))
      setCurrentOrder(updated)
      setMessage(updated.license ? '已查询到授权信息。' : '订单状态已更新；到账核验完成后，授权密钥会显示在此处。')
    } catch (error) { setMessage(error.message || '订单查询失败。') }
    finally { setBusy(false) }
  }

  function clearOrder() {
    if (!window.confirm('确定清除此设备保存的订单查询凭证吗？清除后无法在本设备继续查询这笔订单。')) return
    localStorage.removeItem(ORDER_STORAGE_KEY)
    setCurrentOrder(null)
    setMessage('本设备的订单查询凭证已清除。')
  }

  const orderProduct = currentOrder ? (PRODUCTS.find(item => item.id === currentOrder.product_id) || product) : product
  const amount = currentOrder ? (currentOrder.amount_cents / 100).toFixed(2) : product.price.toFixed(2)
  const mailSubject = encodeURIComponent(`AeRifvX付款凭证 - ${currentOrder?.id || ''}`)
  const mailBody = encodeURIComponent(`订单号：${currentOrder?.id || ''}\n邮箱：${currentOrder?.email || email}\n套餐：${orderProduct.name}\n游戏：${currentOrder?.selected_game || game}\n金额：¥${amount}\n支付方式：${paymentMethod === 'wechat' ? '微信支付' : '支付宝'}\n\n请在此邮件附上付款截图，并确保截图显示真实付款成功状态。`)

  return <>
    <PageHead eyebrow="AERIFVX GAME STORE" title="游戏工具商城" lede="免登录下单 · 清晰定价 · 扫码支付 · 订单凭证安全查询" crumbs={[{ label: 'GAME STORE' }]} />
    <section className="section"><div className="container">
      <div className="store-intro">
        <div><span className="index-no">— 独立核心项目</span><h2 className="display-m">选择你的授权方案</h2><p className="muted">无需注册或登录即可购买。每份授权仅绑定一款游戏，月卡可从全部支持游戏中选择一款激活。</p></div>
        <div className="store-status"><span className="status-dot" /> 订单数据库已连接<br/><small>扫码收款 · 管理员核实到账后发卡</small></div>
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
          <label className="store-label" htmlFor="guest-order-email">联系邮箱（无需注册）</label>
          <input id="guest-order-email" className="store-input" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="用于订单联系，例如 name@example.com" autoComplete="email" />
          <div className="store-payment-methods"><span className="store-label">选择付款方式</span><div className="game-options">
            <button type="button" className={paymentMethod === 'wechat' ? 'active' : ''} onClick={() => setPaymentMethod('wechat')}>微信支付</button>
            <button type="button" className={paymentMethod === 'alipay' ? 'active' : ''} onClick={() => setPaymentMethod('alipay')}>支付宝</button>
          </div></div>
          <button className="btn btn--primary store-buy" type="button" disabled={busy || !email.trim()} onClick={createOrder}>{busy ? '处理中…' : '免登录创建订单'}</button>
          <p className="store-note">邮箱仅用于订单联系，不需要创建账户或设置密码。订单查询凭证保存在当前设备。静态收款码不支持网站自动到账通知，必须核实真实到账后才能发卡。</p>
          {currentOrder && <div className="store-qr-panel">
            <div className="store-qr-heading"><strong>{paymentMethod === 'wechat' ? '微信扫码支付' : '支付宝扫码支付'}</strong><b>¥{(currentOrder.amount_cents / 100).toFixed(2)}</b></div>
            <p>订单号：<code>{currentOrder.id}</code></p>
            <p>联系邮箱：{currentOrder.email}</p>
            <img src={QR[paymentMethod]} alt={paymentMethod === 'wechat' ? '微信收款码' : '支付宝收款码'} />
            <p className="store-note">请核对收款账户与金额后付款。完成后保留付款截图，并通过下方邮件提交订单号和凭证。</p>
            <div className="auth-actions">
              <button type="button" className="btn btn--ghost" onClick={() => navigator.clipboard?.writeText(currentOrder.id)}>复制订单号</button>
              <a className="btn btn--primary" href={`mailto:visionquestion@outlook.com?subject=${mailSubject}&body=${mailBody}`}>提交付款凭证</a>
              <button type="button" className="btn btn--ghost" disabled={busy} onClick={refreshOrder}>查询订单 / 授权</button>
            </div>
            <div className="order-list">
              <strong>订单状态：{currentOrder.payment_status === 'paid' ? '已核验到账' : '等待管理员核验'}</strong>
              {currentOrder.license ? <div className="license-row"><span>{currentOrder.license.game} · {currentOrder.license.status === 'active' ? '授权有效' : currentOrder.license.status}</span><code>{currentOrder.license.license_key}</code><small>到期：{new Date(currentOrder.license.expires_at).toLocaleString()}</small></div> : <p className="muted">核实到账并发卡后，点击“查询订单 / 授权”即可查看密钥。</p>}
              <button type="button" className="btn btn--ghost" onClick={clearOrder}>清除本机订单记录</button>
            </div>
          </div>}
        </div>
        <aside className="store-account"><span className="index-no">— GUEST CHECKOUT</span><h3>访客购买</h3>
          <p className="muted">无需注册、无需登录、无需密码。填写联系邮箱即可创建订单。订单凭证仅保存在本设备，建议不要清除浏览器数据。</p>
          <div className="checkout-summary"><div><small>账户注册</small><strong>不需要</strong></div><div><small>用户登录</small><strong>不需要</strong></div><div><small>授权发放</small><strong>人工核验</strong></div></div>
          <p className="store-note">管理员后台为独立入口，只有管理员需要登录。访客无法访问订单管理与发卡操作。</p>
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
