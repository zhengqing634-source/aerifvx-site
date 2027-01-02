import StoreGreeting from '../components/NewYear'
import { connectivity, isDisconnected } from '../services/reachability'
import {storeOrigin} from '../services/storeOrigin'
import useDialogFocus from '../hooks/useDialogFocus'
import OrderProgress,{awaitingPayment} from '../components/OrderProgress'
import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { createPortal } from 'react-dom'
import useSEO from '../hooks/useSEO'
import '../styles/store.css'
import '../styles/motion.css'
import StoreThemeToggle from '../components/StoreThemeToggle'
import QuickPaymentModal from '../components/QuickPaymentModal'
import LoadingIndicator from '../components/LoadingIndicator'
import { readBuyerSession, BUYER_SESSION_EVENT, buyerAuthenticatedFetch, clearBuyerSession } from '../services/buyerSession'
import ShopAccessGate from '../components/ShopAccessGate'
import useStoreInteractionEffects from '../hooks/useStoreInteractionEffects'
import { fetchJsonWithTimeout } from '../services/network'

const SUPABASE_URL = 'https://pgcveuohlpvygipzbqio.supabase.co'
const SUPABASE_KEY = 'sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const QR = {
  // 从用户上传的真实收款码中解码得到的原始支付链接，按原始内容重新渲染二维码。
  wechat: 'https://api.qrserver.com/v1/create-qr-code/?size=700x700&margin=18&data=wxp%3A%2F%2Ff2f0l1RzFbO9TFJRmLitaKqK2XE8J3A6Hm7VwvSlF3W8_8GBGW0SEDKHXXGudXrXfVoN',
  alipay: 'https://api.qrserver.com/v1/create-qr-code/?size=700x700&margin=18&data=https%3A%2F%2Fqr.alipay.com%2Ffkx18107y7ihrjbn55eye7d'
}
const PRODUCTS = [
  { id: 'delta_day', game: '三角洲', name: '天卡', price: 12, duration: '24 小时', expiryType: 'fixed', category: '射击竞技', accent: 'ice' },
  { id: 'delta_week', game: '三角洲', name: '周卡', price: 40, duration: '7 天', expiryType: 'fixed', category: '射击竞技', accent: 'ice', popular: true },
  { id: 'delta_month', game: '三角洲', name: '月卡', price: 99, duration: '30 天', expiryType: 'fixed', category: '射击竞技', accent: 'ice' },
  { id: 'pubg_day', game: '和平精英', name: '天卡', price: 5, duration: '24 小时', expiryType: 'fixed', category: '射击竞技', accent: 'violet' },
  { id: 'pubg_week', game: '和平精英', name: '周卡', price: 22, duration: '7 天', expiryType: 'fixed', category: '射击竞技', accent: 'violet' },
  { id: 'pubg_month', game: '和平精英', name: '月卡', price: 65, duration: '30 天', expiryType: 'fixed', category: '射击竞技', accent: 'violet' },
  { id: 'zzz_season', game: '绝区零', name: '赛季卡', price: 5.5, duration: '本赛季结束', expiryType: 'season', category: '动作冒险', accent: 'rose' },
  { id: 'genshin_season', game: '原神', name: '赛季卡', price: 6.5, duration: '本赛季结束', expiryType: 'season', category: '开放世界', accent: 'gold' },
  { id: 'yihuan_version', game: '异环', name: '版本卡', price: 12.5, duration: '本版本结束', expiryType: 'version', category: '开放世界', accent: 'mint' },
  { id: 'yihuan_version_5', game: '异环', name: '版本卡', price: 5, duration: '本版本结束', expiryType: 'version', category: '开放世界', accent: 'mint' },
  { id: 'silvercity_version', game: '白银之城', name: '版本卡', price: 16, duration: '本版本结束', expiryType: 'version', category: '开放世界', accent: 'silver' }
]
const ORDER_STORAGE_KEY = 'aerifvx_guest_store_order'
const CATEGORIES = ['全部', '射击竞技', '动作冒险', '开放世界', '开发商自有商品']

export default function GameStore() {
  useStoreInteractionEffects()
  useSEO({ title: '游戏工具商城', description: 'AeRifvX 游戏效率工具独立商城，注册登录后下单，扫码支付，订单与授权统一管理。' })
  const [productId, setProductId] = useState('delta_day')
  const [catalogRows, setCatalogRows] = useState(null);
  const [developerRows, setDeveloperRows] = useState([]);
  const [customSelected, setCustomSelected] = useState(false)
  const [activeCategory, setActiveCategory] = useState('全部')
  const [cardEffect, setCardEffect] = useState('leaves')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [paymentReference, setPaymentReference] = useState('')
  const [referenceBusy, setReferenceBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('wechat')
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showQuickPayment, setShowQuickPayment] = useState(false)
  const [quickPaymentMethod, setQuickPaymentMethod] = useState('wechat')
  const [confirmFlip, setConfirmFlip] = useState(false)
  const [closingPaymentModal, setClosingPaymentModal] = useState(false)
  const [filesOpen, setFilesOpen] = useState(false)
  const [currentOrder, setCurrentOrder] = useState(() => {
    try { return JSON.parse(localStorage.getItem(ORDER_STORAGE_KEY) || 'null') } catch { return null }
  })
  const allProducts = useMemo(() => {
    if (catalogRows === null) return PRODUCTS;
    const legacy = catalogRows.map(row => {
      const base = PRODUCTS.find(item => item.id === row.product_id);
      return base
        ? { ...base, game: row.game, name: row.product_name, price: row.developer_price_cents / 100, duration: row.duration, expiryType: row.expiry_type }
        : { id: row.product_id, game: row.game, name: row.product_name, price: row.developer_price_cents / 100, duration: row.duration, expiryType: row.expiry_type, category: '开发商目录商品', accent: 'ice' };
    });
    const custom = developerRows.map(row => ({
      id: row.product_id, game: row.game, name: row.product_name, price: row.price_cents / 100,
      duration: row.duration, expiryType: 'fixed', category: '开发商自有商品', accent: 'mint',
      description: row.description || ''
    }));
    const serverProducts = [...legacy, ...custom];
    // 服务端暂时不可达或返回空目录时，不要把原有商品全部隐藏。
    return serverProducts.length ? serverProducts : PRODUCTS;
  }, [catalogRows, developerRows]);
  const product = useMemo(() => allProducts.find(p => p.id === productId) || allProducts[0] || PRODUCTS[0], [allProducts, productId]);
  const visibleProducts = useMemo(() => allProducts.filter(item => activeCategory === '全部' || item.category === activeCategory), [allProducts, activeCategory]);
  const categoryOptions = useMemo(() => ['全部', ...Array.from(new Set(allProducts.map(item => item.category).filter(Boolean)))], [allProducts]);
  const [buyerSession, setBuyerSession] = useState(() => readBuyerSession())

  useEffect(() => {
    let alive = true;
    let pending = false, lastSuccess = 0, retry
    const loadStoreCatalog = async (again = false) => {
      if (!alive || pending || Date.now()-lastSuccess < 4000) return
      pending = true
      clearTimeout(retry)
      try {
        const { response, data } = await fetchJsonWithTimeout(SUPABASE_URL + '/functions/v1/create-store-order', {
          method: 'POST', cache: 'no-store',
          headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'list_products' })
        }, 10000);
        if (!response.ok) throw new Error(data.error || '商品目录读取失败');
        if (!alive) return;
        lastSuccess = Date.now()
        setMessage(value => value.startsWith('商品目录暂时无法连接') ? '' : value)
        const rows = data.catalog || [];
        setCatalogRows(rows);
        setDeveloperRows(data.developer_products || []);
        const availableIds = new Set([...rows.map(item => item.product_id), ...(data.developer_products || []).map(item => item.product_id)]);
        setProductId(current => availableIds.has(current) ? current : (rows[0]?.product_id || data.developer_products?.[0]?.product_id || ''));
      } catch (error) {
        if (!alive) return;
        if (!again && !isDisconnected()) retry = setTimeout(() => loadStoreCatalog(true), 1800)
        setMessage('商品目录暂时无法连接，已保留可用商品列表。' + (error.message ? '（' + error.message + '）' : ''));
      } finally { pending = false }
    };
    loadStoreCatalog();
    const refresh = () => { if (document.visibilityState === 'visible') loadStoreCatalog(); };
    connectivity.addEventListener('restored', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { alive = false; clearTimeout(retry); connectivity.removeEventListener('restored', refresh); window.removeEventListener('online', refresh); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);

  useEffect(() => {
    const syncBuyerSession = () => setBuyerSession(readBuyerSession())
    window.addEventListener(BUYER_SESSION_EVENT, syncBuyerSession)
    window.addEventListener('storage', syncBuyerSession)
    return () => { window.removeEventListener(BUYER_SESSION_EVENT, syncBuyerSession); window.removeEventListener('storage', syncBuyerSession) }
  }, [])

  // Keep the catalog anchored to the real document viewport. Mobile browsers may
  // otherwise restore an old scroll offset or apply scroll anchoring after filters
  // change the page height, leaving the hero header partially clipped.
  useEffect(() => {
    const root = document.documentElement
    const body = document.body
    const previous = {
      behavior: root.style.scrollBehavior,
      rootAnchor: root.style.overflowAnchor,
      bodyAnchor: body.style.overflowAnchor
    }
    root.classList.add('arx-store-page-active')
    root.style.scrollBehavior = 'auto'
    root.style.overflowAnchor = 'none'
    body.style.overflowAnchor = 'none'
    const reset = () => {
      window.scrollTo(0, 0)
      requestAnimationFrame(() => window.scrollTo(0, 0))
    }
    reset()
    window.addEventListener('pageshow', reset)
    return () => {
      window.removeEventListener('pageshow', reset)
      root.classList.remove('arx-store-page-active')
      root.style.scrollBehavior = previous.behavior
      root.style.overflowAnchor = previous.rootAnchor
      body.style.overflowAnchor = previous.bodyAnchor
    }
  }, [])


  async function createOrder() {
    if (referenceBusy || busy) return
    if (!product?.id) { setMessage('当前没有可购买的上架商品。'); return }
    if (!buyerSession?.access_token) {
      localStorage.setItem('aerifvx_buyer_return_to', '#/game-store')
      window.location.hash = '#/buyer-account?mode=login'
      return
    }
    if (product.id === 'yihuan_version_5') { setMessage('该商品的服务器订单价格/有效期配置尚未同步，暂时无法下单。请联系管理员。'); return }
    if (!email.trim()) { setMessage('请填写联系邮箱，用于订单查询和授权信息联系。'); return }
    if (customSelected) { setMessage('定制服务需要专人沟通，请通过 AeRifvX 联系入口提交需求。'); return }
    lookup.current = null
    setBusy(true); setMessage('')
    try {
      const { response } = await buyerAuthenticatedFetch(SUPABASE_URL + '/functions/v1/create-store-order', {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ product_id: product.id, selected_game: product.game, email: email.trim(), payment_method: paymentMethod })
      })
      if (!response) {
        localStorage.setItem('aerifvx_buyer_return_to', '#/game-store')
        window.location.hash = '#/buyer-account?mode=login'
        return
      }
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || (response.status === 401 ? '当前登录凭证暂时无法验证，账号登录状态已保留。请检查网络后重试。' : '订单创建失败。'))
      const order = {
        id: data.order_id, guest_token: data.guest_token, email: email.trim(),
        product_id: product.id, selected_game: product.game, payment_method: paymentMethod,
        payment_review_status: 'not_submitted', amount_cents: data.amount_cents,
        payment_status: 'pending', created_at: new Date().toISOString(), license: null
      }
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(order))
      setCurrentOrder(order); setPaymentReference(''); setShowPaymentModal(true)
      setMessage('订单已创建。请核对金额和收款账户后完成付款。')
    } catch (error) { setMessage(error.message || '订单创建失败。') }
    finally { setBusy(false) }
  }

  function closePaymentModal() {
    if (closingPaymentModal) return
    setClosingPaymentModal(true)
    window.setTimeout(() => { setShowPaymentModal(false); setClosingPaymentModal(false) }, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 520)
  }

  function downloadPaymentQr() {
    const method = currentOrder?.payment_method || paymentMethod
    const qrUrl = QR[method]
    if (!qrUrl) {
      setMessage('微信真实收款码尚未配置。为避免误付款，暂不显示示意二维码；请上传有效的微信收款码图片。')
      return
    }
    // 不使用跨域 fetch/blob 下载，移动端直接打开原图，避免 CORS 与 Blob 下载限制。
    const opened = window.open(qrUrl, '_blank')
    if (opened) {
      opened.opener = null
      setMessage('已打开收款码原图。请在图片页面长按，选择保存图片。')
    } else {
      window.location.href = qrUrl
      setMessage('正在打开收款码原图；打开后可长按图片保存。')
    }
  }

  function stillSaved() {
    const saved = JSON.parse(localStorage.getItem(ORDER_STORAGE_KEY) || 'null')
    return saved?.id === currentOrder.id && saved.guest_token === currentOrder.guest_token
  }

  async function confirmPayment() {
    if (busy) return
    if (referenceBusy || !awaitingPayment(currentOrder)) return
    if (!currentOrder?.id || !currentOrder?.guest_token) { setMessage('订单查询凭证无效，请重新打开订单。'); return }
    const reference = paymentReference.trim()
    if (!/^[A-Za-z0-9-]{4,100}$/.test(reference)) { setMessage('请输入支付账单中的交易订单号（4–100位字母、数字或连字符）。'); return }
    setReferenceBusy(true); setMessage('')
    try {
      const response = await fetch(SUPABASE_URL + '/functions/v1/create-store-order', {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit_payment_reference', order_id: currentOrder.id, guest_token: currentOrder.guest_token, payment_reference: reference })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || '提交付款信息失败。')
      if (!stillSaved()) { setMessage('付款信息已提交，本机订单已变更，请在订单中心核对。'); return }
      const updated = { ...currentOrder, payment_reference: reference, payment_review_status: 'pending' }
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(updated)); setCurrentOrder(updated)
      setMessage('支付订单号已提交，正在等待 AeRifvX 管理员审核。')
    } catch (error) { setMessage(error.message || '提交失败，请稍后重试。') }
    finally { setReferenceBusy(false) }
  }

  async function cancelOrder() {
    if (referenceBusy || busy) return
    if (!currentOrder?.id || !currentOrder?.guest_token) { setMessage('订单查询凭证无效，无法取消。'); return }
    if (!window.confirm('确定取消这笔尚未提交付款审核的订单吗？取消后不能恢复。')) return
    lookup.current = null
    setBusy(true); setMessage('')
    try {
      const response = await fetch(SUPABASE_URL + '/functions/v1/create-store-order', {
        method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel_order', order_id: currentOrder.id, guest_token: currentOrder.guest_token })
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || '订单取消失败。')
      if (!stillSaved()) { setMessage('原订单已取消，本机订单已变更。'); return }
      const updated = { ...currentOrder, ...data.order }
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(updated)); setCurrentOrder(updated)
      setMessage('订单已取消，订单记录仍可查询。')
    } catch (error) { setMessage(error.message || '订单取消失败，请稍后重试。') }
    finally { setBusy(false) }
  }

  const lookup = React.useRef(null)
  useEffect(() => {
    function sync(event) {
      if (event.key !== null && event.key !== ORDER_STORAGE_KEY) return
      try {
        const saved = JSON.parse(localStorage.getItem(ORDER_STORAGE_KEY) || 'null')
        if (lookup.current?.manual) setBusy(false)
        lookup.current = null
        setCurrentOrder(saved)
        if (!saved || saved.id !== currentOrder?.id) {
          setShowPaymentModal(false)
          setFilesOpen(false)
          setPaymentReference('')
        }
      } catch { /* Ignore malformed storage. */ }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [currentOrder?.id])
  useEffect(() => () => { lookup.current = null }, [])

  async function refreshOrder(automatic = false) {
    const manual = automatic !== true
    if (busy || referenceBusy || lookup.current || !currentOrder?.id || !currentOrder?.guest_token) return
    const request = { manual }
    lookup.current = request
    if (manual) { setBusy(true); setMessage('') }
    try {
      const snapshot = localStorage.getItem(ORDER_STORAGE_KEY)
      const saved = JSON.parse(snapshot || 'null')
      if (saved?.id !== currentOrder.id || saved.guest_token !== currentOrder.guest_token) return
      const { response, data } = await fetchJsonWithTimeout(SUPABASE_URL + '/functions/v1/create-store-order', {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lookup', order_id: currentOrder.id, guest_token: currentOrder.guest_token })
      }, 12000)
      if (lookup.current !== request || localStorage.getItem(ORDER_STORAGE_KEY) !== snapshot) return
      if (!response.ok) throw new Error(data.error || '订单查询失败。')
      const updated = { ...currentOrder, ...data.order, license: data.license || null, files: data.files || [] }
      localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(updated)); setCurrentOrder(updated)
      if (!manual) return
      setPaymentReference(updated.payment_reference || '')
      setMessage(updated.license?.status === 'revoked' ? '授权已撤销' : updated.license ? '审核通过，授权已发放。' : updated.payment_review_status === 'pending' ? '审核中，请耐心等待。' : updated.payment_review_status === 'rejected' ? '被AeRifvX拒绝' : '订单状态已更新。')
    } catch (error) {
      if (manual && lookup.current === request) setMessage(error.message || '订单查询失败。')
    } finally {
      if (lookup.current === request) {
        lookup.current = null
        if (manual) setBusy(false)
      }
    }
  }

  useEffect(() => {
    if (!showPaymentModal) return
    const bodyOverflow = document.body.style.overflow
    const rootOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'; document.documentElement.style.overflow = 'hidden'
    return () => { document.body.style.overflow = bodyOverflow; document.documentElement.style.overflow = rootOverflow }
  }, [showPaymentModal])

  useEffect(() => {
    if (busy || referenceBusy || !currentOrder?.id || !currentOrder.guest_token) return
    const pending = currentOrder.payment_review_status === 'pending'
    if (!pending && !(currentOrder.payment_status === 'paid' && currentOrder.license?.status === 'active')) return
    let timer, disposed = false
    const visible = () => !disposed && !document.hidden && !isDisconnected()
    function schedule() {
      clearTimeout(timer)
      if (visible()) timer = setTimeout(poll, pending ? 8000 : 20000)
    }
    async function poll() {
      clearTimeout(timer)
      if (!visible()) return
      await refreshOrder(true)
      schedule()
    }
    schedule()
    document.addEventListener('visibilitychange', poll)
    window.addEventListener('online', poll)
    connectivity.addEventListener('lost', schedule)
    connectivity.addEventListener('restored', poll)
    return () => {
      disposed = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', poll)
      window.removeEventListener('online', poll)
      connectivity.removeEventListener('lost', schedule)
      connectivity.removeEventListener('restored', poll)
    }
  }, [currentOrder, busy, referenceBusy])

  function clearOrder() {
    if (!window.confirm('确定清除此设备保存的订单查询凭证吗？清除后无法在本设备继续查询这笔订单。')) return
    if (lookup.current?.manual) setBusy(false)
    lookup.current = null
    localStorage.removeItem(ORDER_STORAGE_KEY); setCurrentOrder(null); setMessage('本设备的订单查询凭证已清除。')
  }

  function openOrderDownloads() {
    setFilesOpen(true)
    closePaymentModal()
    window.setTimeout(() => { window.location.hash = '#/game-store-downloads' }, 560)
  }

  function goToAccountDownloads() { window.location.hash = '#/game-store-downloads' }
  async function copyDeveloperStoreUrl() {
    const url = storeOrigin + '/#/game-store'
    try {
      await navigator.clipboard.writeText(url)
      setMessage('开发商商城网址已复制，可以分享给用户。')
    } catch {
      const area = document.createElement('textarea')
      area.value = url; area.style.position = 'fixed'; area.style.opacity = '0'
      document.body.appendChild(area); area.select()
      const copied = document.execCommand('copy'); area.remove()
      setMessage(copied ? '开发商商城网址已复制，可以分享给用户。' : '复制失败，请长按网址手动复制。')
    }
  }

  function quickLogout() {
    clearBuyerSession()
    setBuyerSession(null)
    setMessage('已退出用户账号。您仍可浏览商城，购买时可重新登录。')
  }

  const orderProduct = currentOrder ? (allProducts.find(item => item.id === currentOrder.product_id) || product) : product
  const orderAmount = currentOrder ? (currentOrder.amount_cents / 100).toFixed(2) : product.price.toFixed(2)
  const paymentPanel = useDialogFocus(!!(showPaymentModal && currentOrder), closePaymentModal)
  const canPay = awaitingPayment(currentOrder)
  const selectedMethod = currentOrder?.payment_method || paymentMethod
  const licenseStartsAt = currentOrder?.license?.starts_at ? Date.parse(currentOrder.license.starts_at) : Number.NaN
  const licenseStarted = Number.isFinite(licenseStartsAt) && licenseStartsAt <= Date.now()
  const licenseNotStarted = currentOrder?.license?.status === 'not_started' || (Number.isFinite(licenseStartsAt) && licenseStartsAt > Date.now())
  const licenseDownloadAllowed = !currentOrder?.license || (currentOrder.license.status === 'active' && licenseStarted && Date.parse(currentOrder.license.expires_at) > Date.now())
  const orderStatus = currentOrder?.license?.status === 'revoked' ? '授权已撤销' :
    licenseNotStarted ? '授权尚未生效' :
    (currentOrder?.license?.status === 'expired' || (currentOrder?.license?.status === 'active' && Date.parse(currentOrder?.license?.expires_at) <= Date.now())) ? '授权已过期' :
    currentOrder?.payment_status === 'cancelled' ? '订单已取消' :
    currentOrder?.payment_review_status === 'pending' ? '付款审核中' :
    currentOrder?.payment_review_status === 'rejected' ? '付款未通过' :
    currentOrder?.payment_status === 'paid' && currentOrder?.license?.status === 'active' && licenseStarted && Date.parse(currentOrder?.license?.expires_at) > Date.now() ? '授权已发放' :
    currentOrder?.payment_status === 'paid' && currentOrder?.delivery_status === 'awaiting_integration' ? '授权适配处理中' :
    currentOrder?.payment_status === 'paid' && currentOrder?.delivery_status === 'awaiting_review' ? '授权模式待确认' :
    currentOrder?.payment_status === 'paid' && currentOrder?.payment_review_status === 'approved' && currentOrder?.delivery_status === 'delivered' ? '已完成交付' :
    currentOrder?.payment_status === 'paid' ? '付款已核实，交付处理中' : '等待付款确认'

  return <main className="store-v2">
    <ShopAccessGate buyerSession={buyerSession} />
    <svg className="store-v2-ribbon-canvas" viewBox="0 0 1440 1800" preserveAspectRatio="none" aria-hidden="true" focusable="false">


      <defs>
        <linearGradient id="arxRibbonA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#36c8ee" stopOpacity=".18"/><stop offset=".45" stopColor="#43bce8" stopOpacity=".82"/><stop offset=".72" stopColor="#9875f5" stopOpacity=".72"/><stop offset="1" stopColor="#f49bc9" stopOpacity=".24"/></linearGradient>
        <linearGradient id="arxRibbonB" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#ffad8a" stopOpacity=".18"/><stop offset=".35" stopColor="#f39ac4" stopOpacity=".78"/><stop offset=".7" stopColor="#a48afa" stopOpacity=".78"/><stop offset="1" stopColor="#45d7c1" stopOpacity=".20"/></linearGradient>
        <linearGradient id="arxRibbonC" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#44d7c2" stopOpacity=".20"/><stop offset=".5" stopColor="#43bde9" stopOpacity=".78"/><stop offset="1" stopColor="#9b82f6" stopOpacity=".20"/></linearGradient>
      </defs>
      <g className="ribbon-pair ribbon-a">
        <animateTransform attributeName="transform" type="translate" values="0 0;14 -9;-8 12;11 5;0 0" keyTimes="0;0.25;0.5;0.75;1" dur="19s" repeatCount="indefinite" />
        <path className="ribbon ribbon-a" d="M-90 170 C80 80 180 230 310 190 S470 110 590 205" fill="none" stroke="url(#arxRibbonA)" strokeWidth="7"/>
        <path className="silk-thread ribbon-a" d="M-90 170 C80 80 180 230 310 190 S470 110 590 205" fill="none"/>
      </g>
      <g className="ribbon-pair ribbon-b">
        <animateTransform attributeName="transform" type="translate" values="0 0;-13 11;9 -8;-10 -4;0 0" keyTimes="0;0.25;0.5;0.75;1" dur="24s" repeatCount="indefinite" />
        <path className="ribbon ribbon-b" d="M900 40 C1040 150 1120 15 1260 120 S1430 230 1510 120" fill="none" stroke="url(#arxRibbonB)" strokeWidth="18"/>
        <path className="silk-thread ribbon-b" d="M900 40 C1040 150 1120 15 1260 120 S1430 230 1510 120" fill="none"/>
      </g>
      <g className="ribbon-pair ribbon-c">
        <animateTransform attributeName="transform" type="translate" values="0 0;16 8;-10 -12;8 10;0 0" keyTimes="0;0.25;0.5;0.75;1" dur="21s" repeatCount="indefinite" />
        <path className="ribbon ribbon-c" d="M180 570 C300 430 420 690 560 570 S720 470 820 610" fill="none" stroke="url(#arxRibbonC)" strokeWidth="11"/>
        <path className="silk-thread ribbon-c" d="M180 570 C300 430 420 690 560 570 S720 470 820 610" fill="none"/>
      </g>
      <g className="ribbon-pair ribbon-d">
        <animateTransform attributeName="transform" type="translate" values="0 0;-15 -10;10 13;-12 6;0 0" keyTimes="0;0.25;0.5;0.75;1" dur="27s" repeatCount="indefinite" />
        <path className="ribbon ribbon-d" d="M1110 430 C980 570 1200 720 1330 650 S1490 560 1550 760" fill="none" stroke="url(#arxRibbonA)" strokeWidth="22"/>
        <path className="silk-thread ribbon-d" d="M1110 430 C980 570 1200 720 1330 650 S1490 560 1550 760" fill="none"/>
      </g>
      <g className="ribbon-pair ribbon-e">
        <animateTransform attributeName="transform" type="translate" values="0 0;10 -14;-13 7;9 11;0 0" keyTimes="0;0.25;0.5;0.75;1" dur="20s" repeatCount="indefinite" />
        <path className="ribbon ribbon-e" d="M-80 1120 C80 1000 160 1190 260 1320 S440 1440 540 1300" fill="none" stroke="url(#arxRibbonB)" strokeWidth="9"/>
        <path className="silk-thread ribbon-e" d="M-80 1120 C80 1000 160 1190 260 1320 S440 1440 540 1300" fill="none"/>
      </g>
      <g className="ribbon-pair ribbon-f">
        <animateTransform attributeName="transform" type="translate" values="0 0;-12 13;15 -7;-8 -11;0 0" keyTimes="0;0.25;0.5;0.75;1" dur="26s" repeatCount="indefinite" />
        <path className="ribbon ribbon-f" d="M760 1050 C900 930 980 1130 1090 1260 S1290 1430 1450 1320" fill="none" stroke="url(#arxRibbonC)" strokeWidth="15"/>
        <path className="silk-thread ribbon-f" d="M760 1050 C900 930 980 1130 1090 1260 S1290 1430 1450 1320" fill="none"/>
      </g>
</svg>

    <div className="store-v2-topbar">
      <Link className="store-v2-brand" to="/game-store" aria-label="返回商城首页"><span className="store-v2-mark">A</span><span><b>AeRifvX</b><small>GAME STORE / DIGITAL ACCESS</small></span></Link>
      <div className="store-v2-tools"><StoreThemeToggle /><button type="button" className="store-v2-logout" onClick={()=>setShowQuickPayment(true)}>快捷缴费</button><button type="button" className="store-v2-logout" onClick={copyDeveloperStoreUrl}>复制商城网址</button>{buyerSession?.access_token ? <><a className="store-v2-logout" href="#/buyer-account" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/game-store')}>账号中心</a><button type="button" className="store-v2-logout" onClick={quickLogout}>退出登录</button></> : <><Link className="store-v2-logout" to="/buyer-account?mode=login" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/game-store')}>账号登录</Link><Link className="store-v2-logout" to="/buyer-account?mode=register" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/game-store')}>注册账号</Link><a className="store-v2-logout" href="#/buyer-password-recovery" onClick={()=>localStorage.setItem('aerifvx_buyer_return_to','#/game-store')}>忘记密码</a></>}</div>
    </div>
    <nav className="store-v2-actionbar arx-liquid-nav" aria-label="商城功能导航">
      <Link to="/game-store" aria-current="page">店铺首页</Link>
      <a href="#store-v2-catalog" onClick={e=>{e.preventDefault();document.getElementById('store-v2-catalog')?.scrollIntoView({behavior:'smooth',block:'start'})}}>全部商品</a>
      <Link to="/game-store-downloads">订单与下载</Link>
      <Link to="/merchant-admin">商家入口</Link>
      <Link to="/game-store-admin">开发商管理</Link>
      <a className="store-v2-action-download" href="#store-order-configuration" onClick={e=>{e.preventDefault();document.getElementById('store-order-configuration')?.scrollIntoView({behavior:'smooth',block:'start'})}}>立即选购 ↗</a>
    </nav>

    <section className="store-v2-hero">
      <div className="store-v2-hero-copy">
        <span className="store-v2-eyebrow"><i /> AERIFVX DIGITAL ACCESS PLATFORM</span>
        <h1>游戏工具商城<span>为每一次体验，提供稳定授权。</span></h1>
        <p>选择项目与授权周期，创建订单后扫码付款。付款信息由服务器接收，管理员核实到账后自动发放授权。</p>
        <div className="store-v2-hero-meta"><span><b>01</b> 精准选择</span><span><b>02</b> 安全支付</span><span><b>03</b> 审核发卡</span></div>
      </div>
      <div className="store-v2-hero-art" aria-hidden="true"><div className="store-v2-orbit orbit-a" /><div className="store-v2-orbit orbit-b" /><div className="store-v2-core"><span>ARX</span><b>ACCESS</b><small>SECURE / VERIFIED</small></div><i className="store-v2-star star-a" /><i className="store-v2-star star-b" /><i className="store-v2-star star-c" /></div>
      <div className="store-v2-hero-foot"><span>STORE SYSTEM <b>ONLINE</b></span><span>登录后下单 · 订单凭证本机保存 · 审核通过后开放下载</span></div>
    </section>

    <StoreGreeting/>
    <section className="store-v2-catalog" id="store-v2-catalog">
      <div className="store-v2-section-head"><div><span className="store-v2-kicker">01 / AUTHORIZATION CATALOG</span><h2>选择授权方案</h2><p>按游戏分类浏览。选择方案后，订单配置会同步更新。</p></div><div className="store-v2-count"><strong>{visibleProducts.filter(item => item.id !== 'yihuan_version_5').length.toString().padStart(2, '0')}</strong><span>AVAILABLE PLANS</span></div></div>
      <div className="store-v2-filter" role="group" aria-label="筛选游戏类别">{categoryOptions.map(category => <button key={category} type="button" className={activeCategory === category ? 'active' : ''} aria-pressed={activeCategory === category} onClick={() => setActiveCategory(category)}>{category}</button>)}</div>
      <div className="store-v2-grid">
        {visibleProducts.map((item, index) => <button key={item.id} type="button" className={'store-v2-card accent-' + item.accent + (productId === item.id && !customSelected ? ' is-selected' : '')} aria-pressed={productId === item.id && !customSelected} onClick={() => { setCustomSelected(false); setProductId(item.id); setCardEffect(previous => { const effects = ['leaves', 'cash', 'meteor', 'aurora'].filter(effect => effect !== previous); return effects[Math.floor(Math.random() * effects.length)] }); document.getElementById('store-order-configuration')?.scrollIntoView({behavior:'smooth',block:'center'}) }}>
          {productId === item.id && !customSelected ? <span key={cardEffect} className={'store-v2-card-effects effect-' + cardEffect} aria-hidden="true">{Array.from({length:cardEffect === 'cash' ? 5 : cardEffect === 'meteor' ? 7 : 9},(_,i)=><i key={i} style={{left:`${(i*37+9)%96}%`,animationDelay:`-${(i*1.17)%5.5}s`,'--fx-drift':`${(i%2?1:-1)*(8+(i%5)*5)}px`,'--fx-rotation':`${(i*43)%100-45}deg`}} />)}</span> : <span className="store-v2-idle-leaves" aria-hidden="true">{Array.from({length:3},(_,i)=><i key={i} style={{left:`${18+i*29}%`,animationDelay:`-${i*2.4}s`,'--idle-drift':`${i%2?9:-8}px`}} />)}</span>}<span className="store-v2-card-top"><small>{String(index + 1).padStart(2, '0')} / {item.game}</small>{item.popular && <em>POPULAR</em>}</span>
          <span className="store-v2-card-symbol" aria-hidden="true">{item.game === '三角洲' ? '△' : item.game === '和平精英' ? '◈' : item.game === '绝区零' ? '✳' : item.game === '原神' ? '✧' : item.game === '异环' ? '◎' : '◇'}</span>
          <strong className="store-v2-card-title">{item.game}<small>{item.name}授权</small></strong>
          <span className="store-v2-price"><b>¥{item.price.toFixed(2)}</b><small>/{item.duration}</small></span>
          <span className="store-v2-card-note">{item.id === 'yihuan_version_5' ? '服务器价格 / 有效期配置未同步，暂不可下单' : item.id.startsWith('d_') ? (item.description || '开发商独立发布的自有商品') : item.expiryType === 'fixed' ? '购买后自动开始计时' : '以官方赛季 / 版本结束日期为准'}</span>
          <span className="store-v2-card-action">{item.id === 'yihuan_version_5' ? '服务器配置同步中 · 暂不可下单' : productId === item.id && !customSelected ? '当前已选中 ✓' : '选择此方案 →'}</span>
        </button>)}
        <button type="button" className={'store-v2-card store-v2-custom' + (customSelected ? ' is-selected' : '')} aria-pressed={customSelected} onClick={() => { setCustomSelected(true); document.getElementById('store-order-configuration')?.scrollIntoView({behavior:'smooth',block:'center'}) }}>
          <span className="store-v2-card-top"><small>{String(visibleProducts.length + 1).padStart(2, '0')} / CUSTOM SERVICE</small><em>BY REQUEST</em></span><span className="store-v2-card-symbol">＋</span><strong className="store-v2-card-title">专属定制<small>按需求沟通报价</small></strong><span className="store-v2-price"><b>¥268</b><small>起</small></span><span className="store-v2-card-note">提交需求后由 AeRifvX 专人沟通，不直接创建标准发卡订单。</span><span className="store-v2-card-action">{customSelected ? '已选择定制服务 ✓' : '了解定制服务 →'}</span>
        </button>
      </div>
    </section>

    <section className="store-v2-checkout-wrap" id="store-order-configuration">
      <div className="store-v2-checkout-head"><div><span className="store-v2-kicker">02 / ORDER CONFIGURATION</span><h2>配置订单</h2><p>确认商品、联系邮箱与付款方式后创建订单。请先登录已审核通过的用户账号。</p></div><span className="store-v2-step">STEP <b>02</b> / 03</span></div>
      <div className={'store-v2-checkout' + (!customSelected ? ' has-selection' : '')}>
        <span className="store-v2-money-field" aria-hidden="true">{Array.from({length:14},(_,i)=><i key={i} style={{left:`${(i*29)%96}%`,animationDelay:`-${(i*11)%15}s`,animationDuration:`${8+(i%6)}s`,'--bill-tilt':`${(i*19)%45-22}deg`}} />)}</span><div className="store-v2-checkout-main">
          <div key={customSelected ? "custom" : product.id} className="store-v2-selected-line arx-selection-detail"><span className="store-v2-selected-icon">✓</span><div><small>当前选择</small><strong>{customSelected ? '专属定制服务' : product.game + ' · ' + product.name}</strong></div><b>{customSelected ? '咨询报价' : '¥' + product.price.toFixed(2)}</b></div>
          {!customSelected ? <>
            <div className="store-v2-summary-grid"><div><small>授权游戏</small><strong>{product.game}</strong></div><div><small>授权时长</small><strong>{product.duration}</strong></div><div><small>到期规则</small><strong>{product.expiryType === 'fixed' ? '购买后计时' : '按赛季 / 版本结束'}</strong></div></div>
            <label className="store-v2-label" htmlFor="guest-order-email">联系邮箱 <small>用于订单通知与查询</small></label>
            <input id="guest-order-email" className="store-v2-input" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email" />
            <div className="store-v2-label">选择付款方式</div>
            <div className="store-v2-methods"><button type="button" className={paymentMethod === 'wechat' ? 'active' : ''} onClick={() => setPaymentMethod('wechat')}><span>微</span> 微信支付</button><button type="button" className={paymentMethod === 'alipay' ? 'active' : ''} onClick={() => setPaymentMethod('alipay')}><span>支</span> 支付宝</button></div>
            <button type="button" className="store-v2-submit" disabled={busy || !email.trim() || !allProducts.length || product.id === 'yihuan_version_5'} onClick={createOrder}>{busy ? <LoadingIndicator label="正在创建订单" variant="inline" /> : !allProducts.length ? '当前暂无上架商品' : product.id === 'yihuan_version_5' ? '该商品暂不可下单' : '确认无误，创建付款订单'} <span>→</span></button>
            <small className="store-v2-secure-note">订单由服务器创建；只有管理员核实真实到账后才会发放授权。</small>
          </> : <div className="store-v2-custom-note"><p>专属定制服务暂不支持自动下单。请通过 AeRifvX 官方联系入口描述需求，确认报价与交付方式。</p><a href="#/contact">联系 AeRifvX ↗</a></div>}
        </div>
        <aside className="store-v2-checkout-aside"><span className="store-v2-kicker">VERIFIED CHECKOUT</span><h3>安全订单流程</h3><p>账号注册、登录与找回密码统一在商城账号中心完成。创建订单时将自动检查登录状态，未登录会引导至账号登录页面。</p><ul><li><b>01</b> 创建订单并核对金额</li><li><b>02</b> 使用对应收款码付款</li><li><b>03</b> 提交交易订单号</li><li><b>04</b> 审核通过后开放下载</li></ul><a href="#/game-store-downloads">查看下载中心 ↗</a></aside>
      </div>
    </section>

    {currentOrder && <section className="store-v2-order-card">
      <div className="store-v2-order-head"><div><span className="store-v2-kicker">03 / ORDER TRACKING</span><h2>最近订单</h2><p>订单状态通过服务器实时查询，审核期间自动刷新。</p></div><span className={'store-v2-status ' + (currentOrder.payment_review_status === 'pending' ? 'pending' : currentOrder.payment_status === 'paid' ? 'success' : currentOrder.payment_review_status === 'rejected' ? 'rejected' : '')}>{orderStatus}</span></div>
      {currentOrder.payment_review_status === 'pending' && <LoadingIndicator label="等待管理员审核 · 系统将自动刷新审核结果" variant="bar" />}
      {!showPaymentModal && <OrderProgress order={currentOrder}/>}<div className="store-v2-order-meta"><div><small>订单编号</small><code>{currentOrder.id}</code></div><div><small>商品</small><strong>{currentOrder.selected_game} · {orderProduct.name}</strong></div><div><small>订单金额</small><strong>¥{orderAmount}</strong></div><div><small>付款方式</small><strong>{selectedMethod === 'wechat' ? '微信支付' : '支付宝'}</strong></div></div>
      {currentOrder.license?.status === 'active' && licenseStarted && Date.parse(currentOrder.license.expires_at) > Date.now() && currentOrder.license.license_key && <div className="store-v2-license"><span>授权密钥</span><code>{currentOrder.license.license_key}</code><small>有效期至 {new Date(currentOrder.license.expires_at).toLocaleString()}</small></div>}
      <div className="store-v2-order-actions"><button type="button" onClick={() => setShowPaymentModal(true)}>打开付款 / 订单窗口</button><button type="button" onClick={refreshOrder} disabled={busy}>{busy ? <LoadingIndicator label="查询中" variant="inline" /> : '刷新订单状态'}</button>{currentOrder.payment_status === 'paid' && currentOrder.payment_review_status === 'approved' && currentOrder.delivery_status === 'delivered' && licenseDownloadAllowed && <button type="button" className="primary" onClick={goToAccountDownloads}>前往下载中心 ↗</button>}{currentOrder.payment_status === 'pending' && currentOrder.payment_review_status === 'not_submitted' && <button type="button" className="subtle" disabled={busy} onClick={cancelOrder}>取消订单</button>}<button type="button" className="subtle" onClick={clearOrder}>清除本机订单凭证</button></div>
      {currentOrder.payment_status === 'paid' && currentOrder.payment_review_status === 'approved' && currentOrder.delivery_status === 'delivered' && licenseDownloadAllowed && <div className="store-v2-files" id="merchant-order-files"><button type="button" onClick={() => setFilesOpen(v => !v)}>{filesOpen ? '收起文件列表' : '查看已授权文件'}</button>{filesOpen && (currentOrder.files?.length ? currentOrder.files.map(file => <a key={file.id} href={file.download_url} target="_blank" rel="noreferrer"><span>{file.file_name}</span><small>{(file.file_size / 1048576).toFixed(2)} MB</small>下载 ↗</a>) : <p>该商品暂未配置可下载文件。</p>)}</div>}
    </section>}
    {message && <div className="store-v2-toast" role="status">{message}</div>}

    {showPaymentModal && currentOrder && createPortal(<div className={'store-v2-modal-backdrop' + (closingPaymentModal ? ' closing' : '')} role="presentation" onClick={closePaymentModal}>
      <section ref={paymentPanel} tabIndex={-1} className="store-v2-payment-modal" role="dialog" aria-modal="true" aria-labelledby="store-payment-title" onClick={event => event.stopPropagation()}>
        <button type="button" className={'store-v2-modal-close'+(closingPaymentModal?' is-closing':'')} onClick={event=>{event.stopPropagation();closePaymentModal()}} aria-label="关闭付款窗口"><span className="store-v2-close-x">×</span><svg className="store-v2-close-plane" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.5 21 3l-5.5 18-3.5-7-9-2.5Z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M12 14 21 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg><span className="store-v2-close-burst" aria-hidden="true">{Array.from({length:14},(_,i)=><i key={i} />)}</span></button>
        <span className="store-v2-kicker">SECURE PAYMENT / ORDER</span><h2 id="store-payment-title">{canPay ? "完成付款" : orderStatus}</h2><OrderProgress order={currentOrder}/>{canPay && <p>请使用{selectedMethod === 'wechat' ? '微信' : '支付宝'}扫描收款码，付款前核对金额与收款方。</p>}
        <div className="store-v2-payment-amount">¥{orderAmount}</div>{canPay && <>{QR[selectedMethod] ? <div className="store-v2-qr"><img src={QR[selectedMethod]} alt={selectedMethod === 'wechat' ? '微信收款码' : '支付宝收款码'} /></div> : <div className="store-v2-qr-unavailable" role="status"><strong>微信收款码暂不可用</strong><span>当前未配置真实收款码。为避免误付款，已停止展示旧示意图。</span></div>}
        <button type="button" className="store-v2-qr-save" onClick={downloadPaymentQr}>{QR[selectedMethod] ? '打开收款码原图 / 保存 ↓' : '收款码暂不可下载'}</button></>}
        <div className="store-v2-modal-order"><span>订单号</span><code>{currentOrder.id}</code><span>商品</span><strong>{currentOrder.selected_game} · {orderProduct.name}</strong><span>付款方式</span><strong>{selectedMethod === 'wechat' ? '微信支付' : '支付宝'}</strong></div>
        {currentOrder.license?.status === 'revoked' ? <div className="store-v2-review rejected"><b>授权已撤销</b><p>该订单对应的授权已被管理员撤销，密钥不再展示。</p></div> :
          licenseNotStarted ? <div className="store-v2-review pending"><b>授权尚未生效</b><p>授权将在 {currentOrder.license?.starts_at ? new Date(currentOrder.license.starts_at).toLocaleString() : '开始时间确认后'} 生效，生效前不会展示密钥或开放下载。</p></div> :
          (currentOrder.license?.status === 'expired' || (currentOrder.license?.status === 'active' && Date.parse(currentOrder.license?.expires_at) <= Date.now())) ? <div className="store-v2-review rejected"><b>授权已过期</b><p>该授权已超过有效期，密钥不再展示。</p></div> :
          currentOrder.payment_status === 'cancelled' ? <div className="store-v2-review rejected"><b>订单已取消</b><p>该订单已在服务器取消，不会进入付款审核或发放授权。</p></div> :
           currentOrder.payment_review_status === 'pending' ? <div className="store-v2-review pending"><b>付款审核中</b><p>管理员正在核验支付订单号，系统会自动刷新状态。</p><LoadingIndicator label="等待管理员审核 · 正在自动查询最新状态" variant="bar" /></div> :
          currentOrder.payment_review_status === 'rejected' ? <div className="store-v2-review rejected"><b>被 AeRifvX 拒绝</b><p>{currentOrder.payment_rejection_reason || '该笔付款信息未通过审核。'}</p></div> :
          currentOrder.payment_status === 'paid' && currentOrder.license?.status === 'active' && licenseStarted && Date.parse(currentOrder.license?.expires_at) > Date.now() ? <div className="store-v2-review success"><b>审核通过 · 授权已发放</b><p>你的授权密钥已发放，项目文件下载权限按订单交付状态开放。</p><button type="button" onClick={openOrderDownloads}>前往下载中心 ↗</button></div> :
          currentOrder.payment_status === 'paid' && currentOrder.delivery_status === 'awaiting_integration' ? <div className="store-v2-review pending"><b>中央授权适配处理中</b><p>付款已核实，授权适配尚未完成，当前不会展示密钥或开放下载。请稍后刷新订单。</p><button type="button" onClick={refreshOrder} disabled={busy}>刷新交付状态</button></div> :
          currentOrder.payment_status === 'paid' && currentOrder.delivery_status === 'awaiting_review' ? <div className="store-v2-review pending"><b>授权模式待确认</b><p>付款已核实，商品授权模式仍在确认中，当前不会展示密钥或开放下载。</p><button type="button" onClick={refreshOrder} disabled={busy}>刷新交付状态</button></div> :
          currentOrder.payment_status === 'paid' && currentOrder.payment_review_status === 'approved' && currentOrder.delivery_status === 'delivered' && licenseDownloadAllowed ? <div className="store-v2-review success"><b>已完成交付</b><button type="button" onClick={goToAccountDownloads}>前往下载中心</button></div> :
          currentOrder.payment_status === 'paid' ? <div className="store-v2-review pending"><b>付款已核实，正在处理交付</b><p>订单已付款，系统正在同步授权与文件状态。请刷新订单查看最新结果。</p><button type="button" onClick={refreshOrder} disabled={busy}>刷新交付状态</button></div> :
          <div className="store-v2-reference"><label htmlFor="store-payment-reference">支付工具订单号</label><input id="store-payment-reference" value={paymentReference} onChange={event => setPaymentReference(event.target.value)} placeholder="输入微信 / 支付宝账单中的交易订单号" maxLength={100} /><button type="button" disabled={referenceBusy || !paymentReference.trim()} onClick={() => { setConfirmFlip(true); window.setTimeout(() => setConfirmFlip(false), 700); confirmPayment() }}>{referenceBusy ? <LoadingIndicator label="提交中" variant="inline" /> : '确认付款并提交审核'}</button><small>提交后进入人工审核；仅凭订单号不代表付款已到账。</small></div>}
        <div className="store-v2-modal-actions">{currentOrder.payment_status === 'pending' && currentOrder.payment_review_status === 'not_submitted' && <button type="button" disabled={busy} onClick={cancelOrder}>取消订单</button>}<button type="button" onClick={() => navigator.clipboard?.writeText(currentOrder.id)}>复制订单号</button><button type="button" onClick={refreshOrder} disabled={busy}>{busy ? <LoadingIndicator label="查询中" variant="inline" /> : '查询订单状态'}</button><button type="button" onClick={closePaymentModal}>关闭窗口</button></div>
      </section>
    </div>, document.body)}
    {showQuickPayment&&<QuickPaymentModal qr={QR} method={quickPaymentMethod} onMethodChange={setQuickPaymentMethod} amount={'¥'+product.price.toFixed(2)} title="快捷缴费" description={`当前选择：${product.game} · ${product.name}。请先创建订单并核对金额，再使用对应收款码付款；付款后需在订单窗口提交真实交易单号。此快捷入口仅展示收款码，不会自动创建订单或确认到账。`} onClose={()=>setShowQuickPayment(false)}/>}
    <footer className="store-v2-footer"><span>AeRifvX / GAME STORE</span><Link to="/home">返回 AeRifvX 官网 ↑</Link></footer>
  </main>
}
