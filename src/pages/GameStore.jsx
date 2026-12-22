import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import useSEO from '../hooks/useSEO'
import PageHead from '../components/PageHead'
import '../styles/store.css'
import '../scripts/store-atmosphere.js'

const SUPABASE_URL = 'https://pgcveuohlpvygipzbqio.supabase.co'
const SUPABASE_KEY = 'sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const QR = {
  wechat: 'https://raw.githubusercontent.com/zhengqing634-source/aerifvx-site/main/public/aerifvx-wechat-payment.svg',
  alipay: 'https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/alipay-qr.jpg'
}
const PRODUCTS = [
  { id: 'delta_day', game: '三角洲', name: '天卡', price: 12, duration: '24 小时', expiryType: 'fixed' },
  { id: 'delta_week', game: '三角洲', name: '周卡', price: 40, duration: '7 天', expiryType: 'fixed' },
  { id: 'delta_month', game: '三角洲', name: '月卡', price: 99, duration: '30 天', expiryType: 'fixed' },
  { id: 'pubg_day', game: '和平精英', name: '天卡', price: 5, duration: '24 小时', expiryType: 'fixed' },
  { id: 'pubg_week', game: '和平精英', name: '周卡', price: 22, duration: '7 天', expiryType: 'fixed' },
  { id: 'pubg_month', game: '和平精英', name: '月卡', price: 65, duration: '30 天', expiryType: 'fixed' },
  { id: 'zzz_season', game: '绝区零', name: '赛季卡', price: 5.5, duration: '本赛季结束', expiryType: 'season' },
  { id: 'genshin_season', game: '原神', name: '赛季卡', price: 6.5, duration: '本赛季结束', expiryType: 'season' },
  { id: 'yihuan_version', game: '异环', name: '版本卡', price: 12.5, duration: '本版本结束', expiryType: 'version' },
  { id: 'silvercity_version', game: '白银之城', name: '版本卡', price: 16, duration: '本版本结束', expiryType: 'version' }
]
const ORDER_STORAGE_KEY = 'aerifvx_guest_store_order'

export default function GameStore() {
  useSEO({ title: '游戏工具商城', description: 'AeRifvX 游戏效率工具独立商城，免登录下单，扫码支付，订单与授权统一管理。' })
  const [productId, setProductId] = useState('delta_day')
  const [customSelected, setCustomSelected] = useState(false)
  const [activeCategory, setActiveCategory] = useState('全部')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [paymentReference, setPaymentReference] = useState('')
  const [referenceBusy, setReferenceBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [accountDownloadTarget, setAccountDownloadTarget] = useState(() => {
    try {
      const merchant = JSON.parse(localStorage.getItem('aerifvx_merchant_session') || 'null')
      const developer = JSON.parse(localStorage.getItem('aerifvx_store_session') || 'null')
      if (merchant?.access_token) return 'merchant'
      if (developer?.access_token) return 'developer'
    } catch {}
    return ''
  })
  const [paymentMethod, setPaymentMethod] = useState('wechat')
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [confirmFlip, setConfirmFlip] = useState(false)
  const [closingPaymentModal, setClosingPaymentModal] = useState(false)
  const [filesOpen, setFilesOpen] = useState(false)
  const [currentOrder, setCurrentOrder] = useState(() => {
    try { return JSON.parse(localStorage.getItem(ORDER_STORAGE_KEY) || 'null') } catch { return null }
  })
  const product = useMemo(() => PRODUCTS.find(p => p.id === productId) || PRODUCTS[0], [productId])
  const categories = ['全部', '射击竞技', '动作冒险', '开放世界']
  const visibleProducts = useMemo(() => PRODUCTS.filter(item => {
    if (activeCategory === '全部') return true
    if (activeCategory === '射击竞技') return ['三角洲', '和平精英'].includes(item.game)
    if (activeCategory === '动作冒险') return item.game === '绝区零'
    return ['原神', '异环', '白银之城'].includes(item.game)
  }), [activeCategory])

  async function createOrder() {
    if (!email.trim()) { setMessage('请填写邮箱，用于订单查询和授权信息联系。'); return }
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/create-store-order`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: product.id, selected_game: product.game, email: email.trim(), payment_method: paymentMethod })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || '订单创建失败。')
      const order = {
        id: data.order_id,
        guest_token: data.guest_token,
        email: email.trim(),
        product_id: product.id,
        selected_game: product.game,
        payment_method: paymentMethod,
        payment_review_status: 'not_submitted',
        amount_cents: data.amount_cents,
        payment_status: 'pending',
        created_at: new Date().toISOString(),
        license: null
      }
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(order))
      setCurrentOrder(order)
      setPaymentMethod(paymentMethod)
      setPaymentReference('')
      setShowPaymentModal(true)
      setMessage('订单已创建，支付窗口已打开。请核对金额与收款账户。')
    } catch (error) { setMessage(error.message || '订单创建失败。') }
    finally { setBusy(false) }
  }

  function closePaymentModal() {
    if (closingPaymentModal) return
    setClosingPaymentModal(true)
    window.setTimeout(() => {
      setShowPaymentModal(false)
      setClosingPaymentModal(false)
    }, 620)
  }

  async function downloadPaymentQr() {
    const method = paymentMethod
    const filename = method === 'wechat' ? 'AeRifvX-微信收款码.svg' : 'AeRifvX-支付宝收款码.jpg'
    try {
      const response = await fetch(QR[method], { mode: 'cors', cache: 'no-cache' })
      if (!response.ok) throw new Error('收款码下载失败')
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = filename
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(objectUrl)
      setMessage(`${method === 'wechat' ? '微信' : '支付宝'}收款码已开始下载。`)
    } catch (error) {
      window.open(QR[method], '_blank', 'noopener,noreferrer')
      setMessage('浏览器未能直接下载，已尝试新窗口打开收款码；可长按图片选择保存。')
    }
  }

  async function confirmPayment() {
    if (!currentOrder?.id || !currentOrder?.guest_token) { setMessage('订单查询凭证无效，请重新打开订单。'); return }
    const reference = paymentReference.trim()
    if (!/^[A-Za-z0-9-]{4,100}$/.test(reference)) { setMessage('请输入支付工具账单中的交易订单号（4–100位字母、数字或连字符）。'); return }
    setReferenceBusy(true)
    setMessage('')
    try {
      const response = await fetch(`${SUPABASE_URL}/functions/v1/create-store-order`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit_payment_reference', order_id: currentOrder.id, guest_token: currentOrder.guest_token, payment_reference: reference })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || '提交付款信息失败。')
      const updated = { ...currentOrder, payment_reference: reference, payment_review_status: 'pending' }
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(updated))
      setCurrentOrder(updated)
      setMessage('支付订单号已提交，服务器已接收，正在等待 AeRifvX 管理员审核。')
    } catch (error) { setMessage(error.message || '提交失败，请稍后重试。') }
    finally { setReferenceBusy(false) }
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
      const updated = { ...currentOrder, ...data.order, license: data.license || null, files: data.files || [] }
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(updated))
      setCurrentOrder(updated)
      setPaymentReference(updated.payment_reference || '')
      setMessage(updated.license?.status === 'revoked' ? '被撤销授权' : updated.license ? '审核通过，授权已发放。' : updated.payment_review_status === 'pending' ? '审核中，请耐心等待。' : updated.payment_review_status === 'rejected' ? '被AeRifvX拒绝' : '订单状态已更新。')
    } catch (error) { setMessage(error.message || '订单查询失败。') }
    finally { setBusy(false) }
  }

  useEffect(() => {
    if (!showPaymentModal) return
    const previousBodyOverflow = document.body.style.overflow
    const previousRootOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousRootOverflow
    }
  }, [showPaymentModal])

  useEffect(() => {
    if (!currentOrder?.id) return
    const shouldWatch = currentOrder.payment_review_status === 'pending' || (currentOrder.payment_status === 'paid' && currentOrder.license?.status === 'active')
    if (!shouldWatch) return
    const timer = setInterval(() => { refreshOrder() }, currentOrder.payment_review_status === 'pending' ? 8000 : 20000)
    return () => clearInterval(timer)
  }, [currentOrder?.id, currentOrder?.payment_review_status, currentOrder?.payment_status, currentOrder?.license?.status])

  function openOrderDownloads() {
    setFilesOpen(true)
    closePaymentModal()
    window.setTimeout(() => {
      document.getElementById('merchant-order-files')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 700)
  }

  function clearOrder() {
    if (!window.confirm('确定清除此设备保存的订单查询凭证吗？清除后无法在本设备继续查询这笔订单。')) return
    localStorage.removeItem(ORDER_STORAGE_KEY)
    setCurrentOrder(null)
    setMessage('本设备的订单查询凭证已清除。')
  }

  function triggerCardFeedback(target) {
    const grid = target.closest('.store-grid')
    if (!grid) return
    grid.querySelectorAll('.store-plan').forEach(card => {
      card.classList.remove('is-selecting', 'is-deselecting')
      if (card === target) {
        void card.offsetWidth
        card.classList.add('is-selecting')
      } else if (card.classList.contains('selected')) {
        card.classList.add('is-deselecting')
        window.setTimeout(() => card.classList.remove('is-deselecting'), 620)
      }
    })
  }

  useEffect(() => {
    const syncAccount = () => {
      let target = ''
      try {
        const merchant = JSON.parse(localStorage.getItem('aerifvx_merchant_session') || 'null')
        const developer = JSON.parse(localStorage.getItem('aerifvx_store_session') || 'null')
        if (merchant?.access_token) target = 'merchant'
        else if (developer?.access_token) target = 'developer'
      } catch {}
      setAccountDownloadTarget(target)
    }
    window.addEventListener('aerifvx-merchant-session', syncAccount)
    window.addEventListener('storage', syncAccount)
    syncAccount()
    return () => {
      window.removeEventListener('aerifvx-merchant-session', syncAccount)
      window.removeEventListener('storage', syncAccount)
    }
  }, [])

  function goToAccountDownloads() {
    window.location.hash = '#/game-store-downloads'
  }

  function quickLogout() {
    localStorage.removeItem('aerifvx_merchant_session')
    localStorage.removeItem('aerifvx_store_session')
    window.dispatchEvent(new Event('aerifvx-merchant-session'))
    window.location.hash = '#/'
  }

  const orderProduct = currentOrder ? (PRODUCTS.find(item => item.id === currentOrder.product_id) || product) : product
  const amount = currentOrder ? (currentOrder.amount_cents / 100).toFixed(2) : product.price.toFixed(2)
  return <>
    <PageHead eyebrow="AERIFVX GAME STORE" title="游戏工具商城" lede="免登录下单 · 清晰定价 · 扫码支付 · 订单凭证安全查询" crumbs={[{ label: 'GAME STORE' }]} titleAction={<div className="store-title-actions"><a className="store-merchant-entry" href="#/game-store-merchant">商家入驻 <span aria-hidden="true">↗</span></a><a className="store-admin-entry" href="#/game-store-admin">管理员登录 <span aria-hidden="true">↗</span></a><button type="button" className="store-header-download" onClick={goToAccountDownloads}>前往下载 ↓</button><button type="button" className="store-quick-logout" onClick={quickLogout}>一键退出登录 <span aria-hidden="true">↗</span></button></div>} />
    <section className="section store-cosmos-section"><div className="container">
      <div className="store-intro">
        <div><span className="index-no">— 独立核心项目</span><h2 className="display-m">选择你的授权方案</h2><p className="muted">无需注册或登录即可购买。每份授权绑定对应游戏；赛季卡 / 版本卡按实际赛季或版本结束日期到期。</p></div>
        <div className="store-status"><span className="status-dot" /> 订单数据库已连接<br/><small>扫码收款 · 管理员核实到账后发卡</small></div>
      </div>
      <div className="store-filter-bar" role="group" aria-label="筛选游戏类别">
        <span className="store-filter-label">探索授权项目</span>
        <div className="store-filter-options">
          {categories.map(category => <button key={category} type="button" className={activeCategory === category ? 'active' : ''} aria-pressed={activeCategory === category} onClick={() => setActiveCategory(category)}>{category}<span>{category === '全部' ? PRODUCTS.length : category === '射击竞技' ? 6 : category === '动作冒险' ? 1 : 3}</span></button>)}
        </div>
        <small className="store-filter-count">显示 {visibleProducts.length} 个方案</small>
      </div>
      <div className="store-grid">
        {visibleProducts.map((item, index) => <button key={item.id} type="button" className={`store-plan${productId === item.id && !customSelected ? ' selected' : ''}`} onClick={event => { triggerCardFeedback(event.currentTarget); setCustomSelected(false); setProductId(item.id) }}>
          <span className="plan-index">0{index + 1} / {item.game}</span><h3>{item.name}</h3>
          <div className="plan-price">¥{item.price.toFixed(2)}<small> / {item.duration}</small></div>
          <p>{item.expiryType === 'fixed' ? '按购买时间自动计算有效期' : '按该赛季 / 版本实际结束日期到期'}</p>
          <div className="plan-games"><span>{item.game}</span></div>
          <span className="plan-select">{productId === item.id ? '已选择方案 ✓' : '选择此方案 →'}</span>
          {productId === item.id && !customSelected && <span className="store-sweep-layer" aria-hidden="true" />}
        </button>)}
        <button type="button" className={`store-plan store-custom-plan${customSelected ? ' selected' : ''}`} aria-label="选择专属定制服务" aria-pressed={customSelected} onClick={event => { triggerCardFeedback(event.currentTarget); setCustomSelected(true); setProductId(null) }}>
          <span className="plan-index">定制服务 / CUSTOM</span><h3>专属定制</h3>
          <div className="plan-price">¥268<small> 起</small></div>
          <p>根据需求沟通报价，暂不在此页面直接创建发卡订单。</p>
          <div className="plan-games"><span>需求定制</span><span>专人沟通</span></div>
          <span className="plan-select">{customSelected ? '已选择定制服务 ✓' : '点击选择定制服务 →'}</span>
          {customSelected && <span className="store-sweep-layer" aria-hidden="true" />}
        </button>
      </div>
      <div className={`store-checkout${customSelected ? '' : ' has-selection'}`}>
        {!customSelected && <span className="store-sweep-layer" aria-hidden="true" />}
        <div className="checkout-main">
          <span className="index-no">— CONFIGURE ORDER</span><h2 className="display-s">配置订单</h2>
          <label className="store-label">授权游戏</label>
          <div className="game-options"><button type="button" className="active" disabled>{product.game}</button></div>
          <div className="checkout-summary">
            <div><small>当前方案</small><strong>{product.name}</strong></div>
            <div><small>{product.expiryType === 'fixed' ? '授权时长' : '授权到期规则'}</small><strong>{product.duration}</strong></div>
            <div><small>应付金额</small><strong className="checkout-price">¥{product.price.toFixed(2)}</strong></div>
          </div>
          <label className="store-label" htmlFor="guest-order-email">联系邮箱（无需注册）</label>
          <input id="guest-order-email" className="store-input" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="用于订单联系，例如 name@example.com" autoComplete="email" />
          <div className="store-payment-methods"><span className="store-label">选择付款方式</span><div className="game-options">
            <button type="button" className={paymentMethod === 'wechat' ? 'active' : ''} onClick={() => setPaymentMethod('wechat')}>微信支付</button>
            <button type="button" className={paymentMethod === 'alipay' ? 'active' : ''} onClick={() => setPaymentMethod('alipay')}>支付宝</button>
          </div></div>
          <div className="store-create-order">
            <div className="store-create-order-copy">
              <strong>确认无误后，创建付款订单</strong>
              <span>当前应付 ¥{product.price.toFixed(2)} · {paymentMethod === 'wechat' ? '微信支付' : '支付宝'}</span>
            </div>
            <button className="btn btn--primary store-buy store-create-order-button" type="button" disabled={busy || !email.trim()} onClick={createOrder}>
              {busy ? '正在创建订单…' : <>确认商品并创建订单 <span aria-hidden="true">→</span></>}
            </button>
            <small className="store-create-order-hint">点击后才会正式生成订单，并打开对应支付二维码。</small>
          </div>
          <p className="store-note">邮箱仅用于订单联系，不需要创建账户或设置密码。订单查询凭证保存在当前设备。静态收款码不支持网站自动到账通知，必须核实真实到账后才能发卡。</p>
          {currentOrder && <button type="button" className="btn btn--primary store-buy" onClick={() => setShowPaymentModal(true)}>打开订单支付窗口</button>}
          {currentOrder && <div className="order-list">
            <strong>最近订单：{currentOrder.license?.status === 'revoked' ? '被撤销授权' : currentOrder.payment_review_status === 'pending' ? '审核中' : currentOrder.payment_review_status === 'rejected' ? '被AeRifvX拒绝' : currentOrder.payment_status === 'paid' ? '审核通过 / 已发卡' : '等待确认付款'}</strong>
            {currentOrder.license && <div className={`license-row${currentOrder.license.status === 'revoked' ? ' license-revoked' : ''}`}><strong>{currentOrder.license.status === 'revoked' ? '被撤销授权' : currentOrder.license.game + ' · ' + (currentOrder.license.status === 'active' ? '授权有效' : currentOrder.license.status)}</strong><code>{currentOrder.license.license_key}</code><small>到期：{new Date(currentOrder.license.expires_at).toLocaleString()}</small></div>}
            {currentOrder.payment_status === 'paid' && currentOrder.payment_review_status === 'approved' && <div className="store-order-download-entry"><button type="button" className="btn btn--primary" onClick={openOrderDownloads}>前往下载 ↓</button></div>}
            {currentOrder.payment_status === 'paid' && currentOrder.payment_review_status === 'approved' && <div className="merchant-order-files" id="merchant-order-files">
              <button type="button" className="btn btn--primary" onClick={() => setFilesOpen(value => !value)}>{filesOpen ? '收起项目文件详情' : '查看项目文件详情'}</button>
              {filesOpen && <div className="merchant-file-detail"><h3>订单项目文件</h3><p className="store-note">文件下载链接限时有效；过期后点击“查询订单 / 授权”刷新。</p>
                {currentOrder.files?.length ? currentOrder.files.map(file => <article className="merchant-download-file" key={file.id}><div><strong>{file.file_name}</strong><small>{(file.file_size / 1024 / 1024).toFixed(2)} MB · {file.description || 'AeRifvX 项目文件'}</small></div><a className="btn btn--primary" href={file.download_url} target="_blank" rel="noreferrer">下载文件 ↗</a></article>) : <p className="store-note">该商品暂未配置可下载项目文件。</p>}
              </div>}
            </div>}
            <div className="auth-actions">
              <button type="button" className="btn btn--ghost" disabled={busy} onClick={refreshOrder}>查询订单 / 授权</button>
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
    {showPaymentModal && currentOrder && createPortal(<div className={`store-modal-backdrop${closingPaymentModal ? ' is-dismissing' : ''}`} role="presentation" onClick={closePaymentModal}>
      {!closingPaymentModal && <div className="store-paper-plane-flight" aria-hidden="true"><span /></div>}
      {closingPaymentModal && <div className="store-ion-burst" aria-hidden="true">{Array.from({ length: 32 }, (_, index) => <i key={index} style={{ '--particle-angle': `${index * 11.25}deg`, '--particle-distance': `${110 + (index % 5) * 26}px`, '--particle-delay': `${(index % 4) * 18}ms` }} />)}</div>}
      <section className={`store-payment-modal${confirmFlip ? ' is-confirming' : ''}${closingPaymentModal ? ' is-dismissing' : ''}`} role="dialog" aria-modal="true" aria-labelledby="store-payment-title" onClick={event => event.stopPropagation()}>
        <button className="store-modal-close" type="button" aria-label="关闭支付窗口" onClick={closePaymentModal} disabled={closingPaymentModal}>×</button>
        <span className="index-no">— SECURE CHECKOUT</span>
        <h2 id="store-payment-title" className="display-s">订单支付</h2>
        <p className="muted">请使用{(currentOrder.payment_method || paymentMethod) === 'wechat' ? '微信' : '支付宝'}扫描下方收款码完成付款。</p>
        <div className="store-modal-amount">¥{(currentOrder.amount_cents / 100).toFixed(2)}</div>
        <div className="store-modal-methods"><span className="active">{(currentOrder.payment_method || paymentMethod) === 'wechat' ? '微信支付' : '支付宝'}</span></div>
        <div className="store-modal-qr-wrap">
          <img src={QR[currentOrder.payment_method || paymentMethod]} alt={(currentOrder.payment_method || paymentMethod) === 'wechat' ? '微信收款码' : '支付宝收款码'} />
        </div>
        <button type="button" className="btn btn--primary store-qr-download" onClick={downloadPaymentQr}>
          <span aria-hidden="true">↓</span> 保存{(currentOrder.payment_method || paymentMethod) === 'wechat' ? '微信' : '支付宝'}收款码
        </button>
        <small className="store-qr-download-hint">可保存到手机相册或文件，付款前请核对收款码及金额。</small>
        <p className="store-modal-payee">{(currentOrder.payment_method || paymentMethod) === 'wechat' ? '微信扫码付款' : '支付宝扫码付款'}</p>
        <div className="store-modal-order store-order-details">
          <span>订单号</span><code>{currentOrder.id}</code>
          <span>游戏 / 套餐</span><strong>{currentOrder.selected_game} · {orderProduct.name}</strong>
          <span>联系邮箱</span><strong>{currentOrder.email}</strong>
        </div>
        {currentOrder.license?.status === 'revoked' ? (
          <div className="store-review-state is-rejected" key="revoked">
            <div className="review-reject-mark">×</div>
            <strong>被撤销授权</strong>
            <p>该订单对应的授权已由 AeRifvX 管理员撤销，当前授权不可继续使用。</p>
          </div>
        ) : currentOrder.payment_review_status === 'pending' ? (
          <div className="store-review-state store-order-detail-item is-pending" key="pending">
            <div className="review-orbit"><span></span><i></i><b></b></div>
            <strong>付款审核中</strong>
            <p>AeRifvX 管理员正在核验支付订单号，请耐心等待。</p>
            <small>系统将自动刷新审核状态</small>
          </div>
        ) : currentOrder.payment_review_status === 'rejected' ? (
          <div className="store-review-state store-order-detail-item is-rejected" key="rejected">
            <div className="review-reject-mark">×</div>
            <strong>被AeRifvX拒绝</strong>
            <p>{currentOrder.payment_rejection_reason || '该笔付款信息未通过审核。'}</p>
            <small>如仍需购买，请重新创建订单。</small>
          </div>
        ) : currentOrder.payment_status === 'paid' && currentOrder.license ? (
          <div className="store-review-state store-order-detail-item is-approved" key="approved">
            <div className="review-approved-mark">✓</div>
            <strong>审核通过 · 自动发卡成功</strong>
            <p>付款已核验，授权密钥已生成。</p>
             <button type="button" className="btn btn--primary" onClick={openOrderDownloads}>前往下载 ↓</button>
          </div>
        ) : (
          <div className="store-reference-submit store-order-detail-item">
            <strong>确认付款</strong>
            <p>付款完成后，请在{currentOrder.payment_method === 'alipay' ? '支付宝' : '微信'}账单详情中复制对应的交易订单号，提交后由 AeRifvX 管理员审核。</p>
            <label htmlFor="store-payment-reference">支付工具订单号</label>
            <input id="store-payment-reference" className="store-input" value={paymentReference} onChange={event => setPaymentReference(event.target.value)} placeholder="粘贴微信 / 支付宝交易订单号" autoComplete="off" maxLength={100} />
            <button type="button" className="btn btn--primary store-reference-confirm" disabled={referenceBusy || !paymentReference.trim()} onClick={() => { setConfirmFlip(true); window.setTimeout(() => setConfirmFlip(false), 950); confirmPayment() }}>
              {referenceBusy ? '正在提交…' : '确认付款并提交审核'}
            </button>
          </div>
        )}
        <div className="auth-actions store-modal-actions">
          <button type="button" className="btn btn--ghost" onClick={() => navigator.clipboard?.writeText(currentOrder.id)}>复制订单号</button>
        </div>
        <button type="button" className="btn btn--ghost store-modal-query" disabled={busy} onClick={refreshOrder}>{busy ? '查询中…' : '查询订单 / 授权状态'}</button>
        <button type="button" className="btn btn--ghost store-cancel-order" onClick={closePaymentModal} disabled={closingPaymentModal}>取消订单 / 关闭付款</button>
        <small className="store-cancel-order-note">当前版本暂不支持服务器撤销订单；此操作会关闭付款窗口，订单仍保留，可重新打开继续处理。</small>
        {currentOrder.license && <div className="license-row"><strong>授权密钥</strong><code>{currentOrder.license.license_key}</code><small>到期：{new Date(currentOrder.license.expires_at).toLocaleString()}</small></div>}
      </section>
    </div>, document.body)}
    <section className="section theme-light"><div className="container store-legal"><h2 className="display-s">使用与安全说明</h2>
      <p>本商城仅面向合法合规的游戏效率辅助、信息展示及设备性能优化工具，不提供作弊、绕过反作弊、盗号或破坏游戏安全机制的服务。</p>
      <p>静态收款码无法向网站发送可靠的自动到账回调。订单必须由管理员核实实际到账后，才能生成并发放28位唯一授权密钥。付款截图本身不等于到账确认。</p>
    </div></section>
  </>
}
