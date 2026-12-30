// Admin reliability patch: bounded auth refresh and frame-batched mobile quota slider.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import '../styles/store.css'
import '../styles/developer-admin-legacy.css'
import { allPages, processGroups, reviewSnapshot, withoutIds } from '../services/adminReview'
import StoreThemeToggle from '../components/StoreThemeToggle'
import LoadingIndicator from '../components/LoadingIndicator'
import TurnstileCaptcha from '../components/TurnstileCaptcha'
import {getAccountDeviceInfo} from '../services/accountDevice'
import { fetchWithTimeout, fetchJsonWithTimeout } from '../services/network'

const SUPABASE_URL = 'https://pgcveuohlpvygipzbqio.supabase.co'
const SUPABASE_KEY = 'sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const ADMIN_USERNAME = '202636915fuip'
const ADMIN_EMAIL = 'zhengqing634@gmail.com'
const formatMaintenanceCountdown=(credits,now,fetchedAt)=>{const grants=Array.isArray(credits?.grants)?credits.grants:[];const remainingMs=grants.reduce((sum,g)=>{const start=new Date(g.starts_at||0).getTime(),end=new Date(g.expires_at||0).getTime();return sum+(Number.isFinite(end)&&end>0?Math.max(0,end-Math.max(now,Number.isFinite(start)?start:now)):0)},0);const seconds=grants.length?Math.max(0,Math.ceil(remainingMs/1000)):Math.max(0,Math.ceil(Number(credits?.total_seconds||0)-Math.max(0,now-fetchedAt)/1000));const days=Math.floor(seconds/86400),hours=Math.floor(seconds%86400/3600),minutes=Math.floor(seconds%3600/60),secs=seconds%60;return `${days}天 ${String(hours).padStart(2,'0')}小时 ${String(minutes).padStart(2,'0')}分 ${String(secs).padStart(2,'0')}秒`}

function MaintenanceQuotaCountdown({credits,fetchedAt}){
  const [now,setNow]=useState(()=>Date.now())
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer)},[])
  return formatMaintenanceCountdown(credits,now,fetchedAt)
}

function MaintenanceGiftPanel({ merchants, busy, onGift }) {
  const [merchantId, setMerchantId] = useState('')
  const [days, setDays] = useState(1)
  const pendingDaysRef = useRef(1)
  const sliderFrameRef = useRef(0)
  const daysLabelRef = useRef(null)
  const hoursLabelRef = useRef(null)
  const approvedMerchants = merchants.filter(merchant => merchant.status === 'approved')

  useEffect(() => () => {
    if (sliderFrameRef.current) cancelAnimationFrame(sliderFrameRef.current)
  }, [])

  // Keep the native range control uncontrolled while dragging. This lets the
  // browser move its thumb at native refresh rate without React re-rendering.
  function handleGiftDaysInput(event) {
    const nextDays = Math.max(1, Math.min(365, Number(event.currentTarget.value) || 1))
    pendingDaysRef.current = nextDays
    if (sliderFrameRef.current) return
    sliderFrameRef.current = requestAnimationFrame(() => {
      sliderFrameRef.current = 0
      const latestDays = pendingDaysRef.current
      if (daysLabelRef.current) daysLabelRef.current.textContent = latestDays + ' 天 · 免费'
      if (hoursLabelRef.current) hoursLabelRef.current.textContent = (latestDays * 24) + ' 小时'
    })
  }

  function commitGiftDays(event) {
    const nextDays = Math.max(1, Math.min(365, Number(event?.currentTarget?.value) || pendingDaysRef.current || 1))
    pendingDaysRef.current = nextDays
    if (sliderFrameRef.current) {
      cancelAnimationFrame(sliderFrameRef.current)
      sliderFrameRef.current = 0
    }
    if (daysLabelRef.current) daysLabelRef.current.textContent = nextDays + ' 天 · 免费'
    if (hoursLabelRef.current) hoursLabelRef.current.textContent = (nextDays * 24) + ' 小时'
    setDays(nextDays)
  }

  return (
    <section className="maintenance-gift-control" aria-label="开发商赠送服务器维护时间">
      <span className="index-no">— DEVELOPER COMPLIMENTARY QUOTA</span>
      <h3>开发商赠送服务器维护时间</h3>
      <p className="store-note">赠送额度独立记录，不产生付款订单；商家端会单独显示“开发商赠送剩余”。赠送时间将累计到店铺当前到期时间之后。</p>
      <label className="store-label">选择商家店铺</label>
      <select className="store-input" value={merchantId} onChange={event => setMerchantId(event.target.value)}>
        <option value="">请选择已审核通过的商家</option>
        {approvedMerchants.map(merchant => <option key={merchant.id} value={merchant.id}>{merchant.store_name || merchant.username || merchant.slug} · {merchant.slug || '无店铺地址'}</option>)}
      </select>
      <div className="maintenance-purchase-heading"><span>赠送时长</span><strong ref={daysLabelRef}>{days} 天 · 免费</strong></div>
      <input
        className="arx-maintenance-gift-range"
        aria-label="赠送服务器维护天数"
        type="range"
        min="1"
        max="365"
        step="1"
        defaultValue="1"
        onInput={handleGiftDaysInput}
        onPointerUp={commitGiftDays}
        onTouchEnd={commitGiftDays}
        onKeyUp={commitGiftDays}
        onBlur={commitGiftDays}
      />
      <div className="maintenance-range-ends"><span>1天</span><span>365天</span></div>
      <div className="maintenance-gift-preview"><span>本次赠送</span><strong ref={hoursLabelRef}>{days * 24} 小时</strong><span>应付 ¥0.00</span></div>
      <button className="btn btn--primary" disabled={busy || !merchantId} onClick={() => onGift(merchantId, pendingDaysRef.current)}>{busy ? '正在赠送…' : '确认赠送 ' + days + ' 天'}</button>
    </section>
  )
}

// Keep the DOM and tab order stable when a card expands or receives new data.
function ReviewWorkspace({ children }) {
  const workspace = useRef(null)
  useLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const grid = workspace.current
    const cards = Array.from(grid.children)
    const resize = () => {
      const style = getComputedStyle(grid)
      const unit = parseFloat(style.gridAutoRows)
      const gap = parseFloat(style.columnGap)
      const spans = cards.map(card => Math.ceil((card.offsetHeight + gap) / unit))
      cards.forEach((card, i) => {
        const end = 'span ' + spans[i]
        if (card.style.gridRowEnd !== end) card.style.gridRowEnd = end
      })
    }
    grid.classList.add('is-measured')
    resize()
    const observer = new ResizeObserver(resize)
    cards.forEach(card => observer.observe(card, { box: 'border-box' }))
    return () => {
      observer.disconnect()
      grid.classList.remove('is-measured')
      cards.forEach(card => { card.style.gridRowEnd = '' })
    }
  }, [])
  return <div className="developer-admin-workspace" ref={workspace}>{children}</div>
}

export default function GameStoreAdmin() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaAttempt, setCaptchaAttempt] = useState(0)
  const [merchantSession, setMerchantSession] = useState(() => { try { return JSON.parse(localStorage.getItem('aerifvx_merchant_session') || 'null') } catch { return null } })
  const [merchantProfile, setMerchantProfile] = useState(null)
  const [merchantOrders, setMerchantOrders] = useState([])
  const [merchantLicenses, setMerchantLicenses] = useState([])
  const [maintenance, setMaintenance] = useState(null)
  const [maintenanceFetchedAt, setMaintenanceFetchedAt] = useState(() => Date.now())
  const [maintenanceMethod, setMaintenanceMethod] = useState('wechat')
  const [maintenanceReference, setMaintenanceReference] = useState('')
  const [maintenanceHours, setMaintenanceHours] = useState(24)
  const [maintenanceGiftFeedback, setMaintenanceGiftFeedback] = useState(null)
  const [maintenancePayments, setMaintenancePayments] = useState([])
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem('aerifvx_store_session') || 'null') } catch { return null }
  })
  const adminRefreshPromiseRef = useRef(null)
  const merchantRefreshPromiseRef = useRef(null)
  const [orders, setOrders] = useState([])
  const [orderHistory, setOrderHistory] = useState([])
  const [deliveryPending, setDeliveryPending] = useState([])
  const [merchants, setMerchants] = useState([])
  const [licenses, setLicenses] = useState([])
  const [revealedLicenseKeys, setRevealedLicenseKeys] = useState({})
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [expiryDates, setExpiryDates] = useState({})
  const [activationProjects, setActivationProjects] = useState([])
  const [projectForm, setProjectForm] = useState({ project_code: '', game: '', adapter_type: 'license_only', public_config: '{\n  "instructions": "将来由对应游戏项目读取此公开配置"\n}' })
  const [newProjectKey, setNewProjectKey] = useState('')
  const [developerCatalog, setDeveloperCatalog] = useState([]);
  const [developerProducts, setDeveloperProducts] = useState([]);
  const [developerProductForm, setDeveloperProductForm] = useState({ game: '', product_name: '', description: '', duration: '永久', price: '' });
  const [fileProducts, setFileProducts] = useState([])
  const [projectFiles, setProjectFiles] = useState([])
  const [fileProductId, setFileProductId] = useState('')
  const [fileDescription, setFileDescription] = useState('')
  const [fileUploading, setFileUploading] = useState(false)
  const [developerSourceFile, setDeveloperSourceFile] = useState(null)
  const [developerRuntimeFiles, setDeveloperRuntimeFiles] = useState([])
  const [developerSourceFiles, setDeveloperSourceFiles] = useState([])
  const [securityOverview, setSecurityOverview] = useState(null)
  const [securityLoading, setSecurityLoading] = useState(false)
  const [securityLoadError, setSecurityLoadError] = useState('')
  const securityRequestRef = useRef(0)
  const handledEvents = useRef(new Set())
  const [selection, setSelection] = useState([])
  const [feedback, setFeedback] = useState({})
  const openEndpoints = (securityOverview?.endpoint_events || []).filter(event =>
    (!event.review_status || event.review_status === 'open') && !handledEvents.current.has(event.id))
  const review = reviewSnapshot(orders, expiryDates)
  const validIds = licenses.filter(item => item.status === 'active' && Date.parse(item.expires_at) > Date.now()).map(item => item.id)
  const validSet = new Set(validIds)
  const selectedSet = new Set(selection)
  const selectedIds = validIds.filter(id => selectedSet.has(id))
  function report(area, message) {
    setFeedback(old => ({ ...old, [area]: message }))
  }
  const securityTrend = Array.isArray(securityOverview?.trend_24h) ? securityOverview.trend_24h : []
  const securityTrendMax = Math.max(1, ...securityTrend.map(bucket => Number(bucket.threat_count || 0) + Number(bucket.endpoint_count || 0)))


  function sortMerchantRows(rows) {
    const priority = { pending: 0, approved: 1, rejected: 2, suspended: 3 }
    return [...(rows || [])].sort((a, b) => (priority[a.status] ?? 4) - (priority[b.status] ?? 4) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  }

  async function refreshAdminSession(activeSession) {
    if (adminRefreshPromiseRef.current) return adminRefreshPromiseRef.current
    const saved = JSON.parse(localStorage.getItem('aerifvx_store_session') || 'null')
    if (!saved?.access_token) throw new Error('请重新登录管理员账号。')
    if (saved.access_token !== activeSession.access_token) return saved
    if (!activeSession?.refresh_token) throw new Error('管理员登录已过期，请重新登录。')
    adminRefreshPromiseRef.current = (async () => {
      const controller = new AbortController()
      const timeoutId = window.setTimeout(() => controller.abort(), 10000)
      try {
        const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
          method: 'POST',
          headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: activeSession.refresh_token }),
          signal: controller.signal
        })
        const data = await response.json().catch(() => ({}))
        const latest = JSON.parse(localStorage.getItem('aerifvx_store_session') || 'null')
        if (!latest) throw new Error('已退出管理员账号。')
        if (latest.access_token !== activeSession.access_token) return latest
        if (!response.ok || !data.access_token || !data.refresh_token) {
          if (![400,401].includes(response.status)) throw new Error('登录服务暂时不可用，已保留会话，请稍后刷新。')
          localStorage.removeItem('aerifvx_store_session')
          setSession(null)
          throw new Error('管理员登录凭据已失效，请重新登录。')
        }
        if (data.user?.email?.toLowerCase() !== ADMIN_EMAIL || !data.user?.email_confirmed_at) {
          localStorage.removeItem('aerifvx_store_session')
          setSession(null)
          throw new Error('刷新后的账户不具备管理员身份，请使用管理员账户重新登录。')
        }
        localStorage.setItem('aerifvx_store_session', JSON.stringify(data))
        setSession(data)
        return data
      } catch (error) {
        if (error?.name === 'AbortError') throw new Error('管理员会话续期超时（10秒），请检查网络后点击重新读取。')
        throw error
      } finally {
        window.clearTimeout(timeoutId)
      }
    })()
    const refreshPromise = adminRefreshPromiseRef.current
    try { return await refreshPromise }
    finally {
      if (adminRefreshPromiseRef.current === refreshPromise) adminRefreshPromiseRef.current = null
    }
  }

  async function callAdmin(payload, activeSession = session) {
    if (!activeSession?.access_token) throw new Error('登录状态已失效，请重新登录。')
    try {
      const send = async token => {
        const response = await fetchWithTimeout(`${SUPABASE_URL}/functions/v1/store-admin`, {
          method: 'POST',
          headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }, 10000)
        const raw = await response.text()
        let data = {}
        try { data = raw ? JSON.parse(raw) : {} } catch { throw new Error('管理员服务返回了无法识别的数据，请稍后重试。') }
        return { response, data }
      }
      let currentSession = activeSession
      if (activeSession.expires_at && activeSession.expires_at * 1000 <= Date.now() + 30000) {
        currentSession = await refreshAdminSession(activeSession)
      }
      let result = await send(currentSession.access_token)
      if (result.response.status === 401) {
        currentSession = await refreshAdminSession(currentSession)
        result = await send(currentSession.access_token)
      }
      if (!result.response.ok) {
        if (result.response.status === 401) {
          localStorage.removeItem('aerifvx_store_session')
          setSession(null)
          throw new Error('管理员身份验证失败，请重新登录。')
        }
        throw new Error(result.data.error || `管理员请求失败（${result.response.status}）`)
      }
      return result.data
    } catch (error) {
      if (/网络请求超时/.test(error?.message || '')) throw new Error('管理员请求超时（10秒），请检查网络后重试。')
      throw error
    }
  }

  async function refreshMerchantSession(activeSession) {
    if (!activeSession?.refresh_token) throw new Error('商家登录凭据缺少续期令牌，请重新登录。')
    const readStoredSession = () => {
      try { return JSON.parse(localStorage.getItem('aerifvx_merchant_session') || 'null') } catch { return null }
    }
    const storedBeforeRefresh = readStoredSession()
    if (storedBeforeRefresh?.access_token && storedBeforeRefresh.refresh_token &&
        storedBeforeRefresh.refresh_token !== activeSession.refresh_token) {
      setMerchantSession(storedBeforeRefresh)
      window.dispatchEvent(new Event('aerifvx-merchant-session'))
      return storedBeforeRefresh
    }
    if (merchantRefreshPromiseRef.current) return merchantRefreshPromiseRef.current

    merchantRefreshPromiseRef.current = (async () => {
      const response = await fetchWithTimeout(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: activeSession.refresh_token })
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok || !data.access_token || !data.refresh_token) {
        const latest = readStoredSession()
        if (latest?.access_token && latest.refresh_token &&
            latest.refresh_token !== activeSession.refresh_token) return latest
        throw new Error('商家登录状态暂时无法续期，请检查网络后重试；系统不会自动退出账号。')
      }
      if (activeSession.user?.id && data.user?.id && activeSession.user.id !== data.user.id) {
        throw new Error('商家会话身份校验失败，请重新登录。')
      }
      const latest = readStoredSession()
      // 用户若已主动退出，不允许迟到的续期响应重新写回登录状态。
      if (!latest?.access_token || !latest.refresh_token) return null
      // 其他标签页若已完成令牌轮换，保留更新后的会话。
      if (latest.refresh_token !== activeSession.refresh_token) return latest
      const nextSession = { ...activeSession, ...data, merchant_slug: activeSession.merchant_slug || latest.merchant_slug }
      localStorage.setItem('aerifvx_merchant_session', JSON.stringify(nextSession))
      setMerchantSession(nextSession)
      window.dispatchEvent(new Event('aerifvx-merchant-session'))
      return nextSession
    })()
    const activePromise = merchantRefreshPromiseRef.current
    try { return await activePromise }
    finally {
      if (merchantRefreshPromiseRef.current === activePromise) merchantRefreshPromiseRef.current = null
    }
  }

  async function callMerchant(payload, activeSession = merchantSession) {
    if (!activeSession?.access_token) throw new Error('请先登录商家账号。')
    const send = active => fetchWithTimeout(SUPABASE_URL + '/functions/v1/merchant-portal', {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + active.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
    let currentSession = activeSession
    let response = await send(currentSession)
    if (response.status === 401 && currentSession.refresh_token) {
      currentSession = await refreshMerchantSession(currentSession)
      if (!currentSession?.access_token) throw new Error('商家会话已退出，请重新登录。')
      response = await send(currentSession)
    }
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      if (response.status === 401) throw new Error('商家身份验证失败，请检查网络后重新登录。')
      throw new Error(data.error || '商家请求失败')
    }
    return data
  }

  async function loadMerchantAccount(activeSession = merchantSession) {
    // Profile, maintenance, orders and licenses are independent reads.
    // Run them together to avoid serial cross-region round trips on login.
    const [profileData, maintenanceData, orderData, licenseData] = await Promise.all([
      callMerchant({ action: 'profile', ...getAccountDeviceInfo() }, activeSession),
      callMerchant({ action: 'maintenance_status' }, activeSession),
      callMerchant({ action: 'merchant_orders' }, activeSession),
      callMerchant({ action: 'merchant_licenses' }, activeSession)
    ])
    setMerchantProfile(profileData.merchant)
    let latestSession = activeSession
    try {
      const storedSession = JSON.parse(localStorage.getItem('aerifvx_merchant_session') || 'null')
      if (storedSession?.access_token && storedSession?.refresh_token) latestSession = storedSession
    } catch {}
    const syncedSession = { ...latestSession, merchant_slug: profileData.merchant?.slug }
    localStorage.setItem('aerifvx_merchant_session', JSON.stringify(syncedSession))
    setMerchantSession(syncedSession)
    window.dispatchEvent(new Event('aerifvx-merchant-session'))
    setMaintenance(maintenanceData.maintenance)
    setMaintenanceFetchedAt(Date.now())
    setMerchantOrders(orderData.orders || [])
    setMerchantLicenses(licenseData.licenses || [])
  }

  async function submitMaintenancePayment() {
    setBusy(true); setNotice('')
    try {
      await callMerchant({ action: 'submit_maintenance_payment', requested_hours: maintenanceHours, payment_method: maintenanceMethod, payment_reference: maintenanceReference })
      setMaintenanceReference('')
      await loadMerchantAccount()
      setNotice('维护费申请已提交，等待开发商核验真实到账。')
    } catch (error) { setNotice(error.message || '提交失败。') }
    finally { setBusy(false) }
  }


  async function giftMerchantMaintenance(merchantId, days) {
    if (!merchantId) { setNotice('请先选择需要赠送维护时间的商家。'); return }
    setBusy(true); setNotice('')
    setMaintenanceGiftFeedback({ status: 'loading', title: '正在赠送服务器维护时间' })
    try {
      const result = await callAdmin({ action: 'gift_merchant_maintenance', merchant_id: merchantId, days, note: '开发商赠送服务器维护时间' })
      const merchant = merchants.find(item => item.id === merchantId)
      setMaintenanceGiftFeedback({ status: 'success', title: '服务器维护时间赠送成功', merchant: merchant?.store_name || merchant?.username || merchant?.slug || '指定商家', hours: days * 24, message: result.message || '赠送额度已独立记账，并已累计到店铺维护期限。' })
      // Refresh in the background so a slow list reload never delays the success dialog.
      loadOrders().catch(() => {})
    } catch (error) {
      setMaintenanceGiftFeedback({ status: 'error', title: '赠送未完成', message: error.message || '赠送维护时间失败，请稍后重试。' })
    } finally { setBusy(false) }
  }

  async function loadSecurityOverview(activeSession = session, silent = false) {
    if (!activeSession?.access_token) {
      setSecurityLoading(false)
      setSecurityLoadError('管理员登录状态不可用，请重新登录后读取安全数据。')
      return
    }
    const request = ++securityRequestRef.current
    if (!silent) setSecurityLoading(true)
    try {
      const data = await callAdmin({ action: 'get_security_overview', limit: 30 }, activeSession)
      if (!data?.security || typeof data.security !== 'object') throw new Error('安全中心返回数据不完整，请稍后重试。')
      if (request !== securityRequestRef.current) return
      setSecurityOverview(data.security)
      setSecurityLoadError('')
    } catch (error) {
      if (request !== securityRequestRef.current) return
      const message = error.message || '安全中心读取失败。'
      setSecurityLoadError(message)
      if (!silent) setNotice(message)
    } finally {
      if (request === securityRequestRef.current) setSecurityLoading(false)
    }
  }

  function dismissEndpoints(ids) {
    for (const id of ids) handledEvents.current.add(id)
    setSecurityOverview(previous => previous && ({
      ...previous, endpoint_events: (previous.endpoint_events || []).filter(event => !ids.has(event.id))
    }))
  }

  async function updateSecurityEventReview(sourceType, sourceEventId, status) {
    const label = status === 'resolved' ? '标记为已解决' : '标记为已确认'
    if (!window.confirm(`确定将该安全事件${label}吗？`)) return
    setBusy(true); setNotice('')
    try {
      await callAdmin({ action: 'set_security_event_review', source_type: sourceType, source_event_id: String(sourceEventId), status })
      if (sourceType === 'endpoint') {
        dismissEndpoints(new Set([sourceEventId]))
        report('events', '事件已处理，已移出待办。')
      }
      void loadSecurityOverview(session, true)
      setNotice(`安全事件已${label}。`)
    } catch (error) {
      if (sourceType === 'endpoint') report('events', error.message || '更新失败，请重试。')
      setNotice(error.message || '更新安全事件处理状态失败。')
    } finally {
      setBusy(false)
    }
  }

  async function releaseSecurityBlock(block) {
    if (!window.confirm('确定解除该匿名来源的封锁 / 黑名单？如果该来源继续触发异常阈值，系统仍可能再次自动封锁。')) return
    setBusy(true); setNotice('')
    try {
      await callAdmin({ action: 'release_security_ip_block', fingerprint_hash: block.fingerprint_hash })
      await loadSecurityOverview()
      setNotice('已解除该来源封锁 / 黑名单；后续异常请求仍会受到自动限流。')
    } catch (error) {
      setNotice(error.message || '解除封锁失败。')
    } finally {
      setBusy(false)
    }
  }

  async function blacklistSecurityBlock(block) {
    if (!window.confirm('确定将该匿名来源加入永久 IP 黑名单？该来源后续访问所有已接入防护的接口都会被拒绝，只有管理员手动解除后才能恢复。')) return
    setBusy(true); setNotice('')
    try {
      await callAdmin({ action: 'blacklist_security_ip', fingerprint_hash: block.fingerprint_hash })
      await loadSecurityOverview()
      setNotice('该来源已加入永久黑名单；如出现误判，可在黑名单列表手动解除。')
    } catch (error) { setNotice(error.message || '加入黑名单失败。') }
    finally { setBusy(false) }
  }

  async function setSecurityEmergencyMode(enabled) {
    const action = enabled ? '开启' : '关闭'
    if (!window.confirm(`确定${action}紧急保护模式吗？${enabled ? '开启后，各受保护接口的每分钟来源阈值将从 60 降至 40，单接口/凭证阈值从 10 降至 6。正常用户可能更容易触发限流。' : '关闭后恢复正常限流阈值。'}`)) return
    setBusy(true); setNotice('')
    try {
      await callAdmin({ action: 'set_security_emergency_mode', enabled })
      await loadSecurityOverview()
      setNotice(`已${action}紧急保护模式。`)
    } catch (error) {
      setNotice(error.message || `${action}紧急保护模式失败。`)
    } finally {
      setBusy(false)
    }
  }

  async function loadProjectFiles(activeSession = session) {
    const data = await callAdmin({ action: 'list_product_files' }, activeSession)
    setFileProducts(data.products || [])
    setProjectFiles(data.files || [])
    setDeveloperSourceFiles(data.sources || [])
    setFileProductId(current => current || data.products?.[0]?.product_id || '')
  }

  async function loadDeveloperProducts(activeSession = session) {
    const data = await callAdmin({ action: 'list_store_catalog' }, activeSession);
    setDeveloperCatalog(data.catalog || []);
    setDeveloperProducts(data.developer_products || []);
  }

  async function createDeveloperProduct() {
    const form = developerProductForm;
    const price = Number(form.price);
    if (form.game.trim().length < 2 || form.product_name.trim().length < 2 || !Number.isFinite(price) || price <= 0) {
      setNotice('请填写有效的商品分类、商品名称和售价。');
      return;
    }
    setBusy(true); setNotice('');
    try {
      const data = await callAdmin({
        action: 'create_developer_custom_product',
        game: form.game.trim(),
        product_name: form.product_name.trim(),
        description: form.description.trim(),
        duration: form.duration.trim() || '永久',
        price_cents: Math.round(price * 100)
      });
      setDeveloperProductForm({ game: '', product_name: '', description: '', duration: '永久', price: '' });
      await loadDeveloperProducts();
      await loadProjectFiles();
      setNotice('开发商自有商品已发布，并已同步到开发商商城。');
    } catch (error) { setNotice(error.message || '开发商商品发布失败。'); }
    finally { setBusy(false); }
  }

  async function changeDeveloperProductPrice(item) {
    const raw = window.prompt('修改「' + item.game + ' · ' + item.product_name + '」的售价（元）', (item.price_cents / 100).toFixed(2));
    if (raw === null) return;
    const value = Number(raw.trim());
    if (!Number.isFinite(value) || value <= 0 || value > 1000000 || !/^\d{1,7}(?:\.\d{1,2})?$/.test(raw.trim())) { setNotice('请输入大于0且不超过1000000元、最多两位小数的有效价格。'); return; }
    setBusy(true); setNotice('');
    try { await callAdmin({ action: 'set_developer_custom_product_price', product_id: item.product_id, price_cents: Math.round(value * 100) }); await loadDeveloperProducts(); setNotice('开发商自有商品售价已更新。'); }
    catch (error) { setNotice(error.message || '商品售价更新失败。'); }
    finally { setBusy(false); }
  }

  async function changeCatalogPrice(item) {
    const raw = window.prompt('修改「' + item.game + ' · ' + item.product_name + '」的开发商目录售价（元）', (item.developer_price_cents / 100).toFixed(2));
    if (raw === null) return;
    const value = Number(raw.trim());
    if (!Number.isFinite(value) || value <= 0 || value > 1000000 || !/^\d{1,7}(?:\.\d{1,2})?$/.test(raw.trim())) { setNotice('请输入大于0且不超过1000000元、最多两位小数的有效价格。'); return; }
    setBusy(true); setNotice('');
    try { await callAdmin({ action: 'set_store_catalog_price', product_id: item.product_id, price_cents: Math.round(value * 100) }); await loadDeveloperProducts(); setNotice('开发商目录售价已更新；商家自行设置的售价不会被覆盖。'); }
    catch (error) { setNotice(error.message || '目录售价更新失败。'); }
    finally { setBusy(false); }
  }

  async function toggleDeveloperProduct(item) {
    const active = !item.active;
    if (!window.confirm('确定将「' + item.game + ' · ' + item.product_name + '」' + (active ? '重新上架' : '下架') + '？')) return;
    setBusy(true); setNotice('');
    try {
      await callAdmin({ action: 'set_developer_custom_product', product_id: item.product_id, active });
      await loadDeveloperProducts();
      setNotice(active ? '开发商自有商品已重新上架。' : '开发商自有商品已下架，开发商商城将同步隐藏。');
    } catch (error) { setNotice(error.message || '商品状态更新失败。'); }
    finally { setBusy(false); }
  }

  async function toggleCatalogProduct(item) {
    const active = !item.active;
    if (!window.confirm('确定将开发商目录商品「' + item.game + ' · ' + item.product_name + '」' + (active ? '上架' : '下架') + '？关联商家店铺将按目录状态同步。')) return;
    setBusy(true); setNotice('');
    try {
      await callAdmin({ action: 'set_store_catalog_product', product_id: item.product_id, active });
      await loadDeveloperProducts();
      setNotice(active ? '开发商目录商品已上架。' : '开发商目录商品已下架，开发商及关联商家店铺将同步隐藏。');
    } catch (error) { setNotice(error.message || '目录商品状态更新失败。'); }
    finally { setBusy(false); }
  }

  async function uploadDeveloperFiles() {
    const runtimeFiles = developerRuntimeFiles
    const sourceFile = developerSourceFile
    const isCustomProduct = fileProductId.startsWith('d_')
    if (!runtimeFiles.length || (!isCustomProduct && !sourceFile)) { setNotice(isCustomProduct ? '请至少选择一个运行文件。' : '请至少选择一个运行文件，并同时上传源码 ZIP。'); return }
    if (runtimeFiles.length > 20) { setNotice('单次最多批量上传20个运行文件。'); return }
    if (runtimeFiles.some(file => file.size < 1 || file.size > 200 * 1024 * 1024) || (sourceFile && (sourceFile.size < 1 || sourceFile.size > 200 * 1024 * 1024))) { setNotice('每个运行文件和源码 ZIP 均须在1字节至200MB之间。'); return }
    const totalRuntimeBytes = runtimeFiles.reduce((sum, file) => sum + file.size, 0)
    if (totalRuntimeBytes + (sourceFile?.size || 0) > 500 * 1024 * 1024) { setNotice('本批次文件总量不能超过500MB，请分批上传。'); return }
    if (sourceFile && !sourceFile.name.toLowerCase().endsWith('.zip')) { setNotice('源码必须为 ZIP 格式。'); return }
    if (!fileProductId || !session?.user?.id) { setNotice('请先选择对应商品。'); return }
    setFileUploading(true); setNotice('')
    const uploadedPaths = []
    try {
      const uploadSession = session.expires_at * 1000 <= Date.now()+60000 ? await refreshAdminSession(session) : session
      const uploadOne = async (file, folder) => {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'project-file'
        const path = session.user.id + '/' + folder + '/' + crypto.randomUUID() + '-' + safeName
        const upload = await fetch(SUPABASE_URL + '/storage/v1/object/store-project-files/' + path, {
          method: 'POST',
          headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + uploadSession.access_token, 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false', 'cache-control': '3600' },
          body: file
        })
        const uploadData = await upload.json().catch(() => ({}))
        if (!upload.ok) throw new Error(uploadData.message || uploadData.error || '开发商文件上传失败。')
        uploadedPaths.push(path)
        return path
      }
      const runtimeResults = []
      let scan = null
      if (sourceFile && !isCustomProduct) {
        const sourcePath = await uploadOne(sourceFile, 'developer-source')
        await callAdmin({ action: 'register_developer_source', product_id: fileProductId, storage_path: sourcePath, file_name: sourceFile.name, file_size: sourceFile.size, mime_type: sourceFile.type || 'application/zip' })
        setNotice('正在扫描源码 ZIP，完成后再核对运行文件。')
        scan = await callAdmin({ action: 'analyze_developer_source', product_id: fileProductId })
      }
      for (const runtimeFile of runtimeFiles) {
        const runtimePath = await uploadOne(runtimeFile, 'developer')
        const registered = await callAdmin({ action: 'register_developer_file', product_id: fileProductId, storage_path: runtimePath, file_name: runtimeFile.name, file_size: runtimeFile.size, mime_type: runtimeFile.type || 'application/octet-stream', description: fileDescription })
        runtimeResults.push(registered.file)
      }
      setDeveloperRuntimeFiles([]); setDeveloperSourceFile(null); setFileDescription('')
      await loadProjectFiles()
      const ready = runtimeResults.filter(file => file.status === 'active').length
      setNotice('已写入中央授权 SDK：' + ready + ' 个。待适配：' + (runtimeResults.length-ready) + ' 个，待适配文件不会开放下载。' + (scan?.source?.authorization_mode === 'merchant' ? '源码含原有授权，请复核。' : ''))
    } catch (error) {
      await loadProjectFiles().catch(() => {})
      setNotice((error.message || '文件上传失败。') + (uploadedPaths.length ? ' 已上传的文件可能仍保留在私有存储中，请检查文件列表。' : ''))
    } finally { setFileUploading(false) }
  }
  async function deleteProjectFile(file) {
    if (!window.confirm('确定删除文件「' + file.file_name + '」？删除后相关商家订单的文件详情也将立即失效，用户无法下载。')) return
    setBusy(true); setNotice('')
    try {
      await callAdmin({ action: 'delete_product_file', file_id: file.id })
      await loadProjectFiles()
      setNotice('文件已删除，相关订单详情不再提供下载。')
    } catch (error) { setNotice(error.message || '删除文件失败。') }
    finally { setBusy(false) }
  }

  async function loadActivationProjects(activeSession = session) {
    const data = await callAdmin({ action: 'list_activation_projects' }, activeSession)
    setActivationProjects(data.projects || [])
  }

  async function createActivationProject() {
    setBusy(true); setNotice(''); setNewProjectKey('')
    try {
      const config = JSON.parse(projectForm.public_config || '{}')
      if (!projectForm.project_code.trim() || !projectForm.game.trim()) throw new Error('请填写项目代码和对应游戏。')
      const data = await callAdmin({
        action: 'create_activation_project',
        project_code: projectForm.project_code.trim().toLowerCase(),
        game: projectForm.game.trim(),
        adapter_type: projectForm.adapter_type,
        public_config: config
      })
      setNewProjectKey(data.project_key || '')
      setProjectForm({ project_code: '', game: '', adapter_type: 'license_only', public_config: '{\n  "instructions": "将来由对应游戏项目读取此公开配置"\n}' })
      await loadActivationProjects()
      setNotice('激活项目已创建。项目访问密钥只显示这一次，请立即复制并安全保存。')
    } catch (error) { setNotice(error.message || '创建激活项目失败。') }
    finally { setBusy(false) }
  }

  async function setProjectEnabled(project, enabled) {
    if (!window.confirm(`确定${enabled ? '启用' : '停用'}项目 ${project.project_code}？`)) return
    setBusy(true); setNotice('')
    try {
      await callAdmin({ action: 'set_activation_project', project_id: project.id, enabled })
      await loadActivationProjects()
      setNotice(`项目已${enabled ? '启用' : '停用'}。`)
    } catch (error) { setNotice(error.message || '项目状态更新失败。') }
    finally { setBusy(false) }
  }

  async function rotateProjectKey(project) {
    if (!window.confirm(`确定为 ${project.project_code} 重新生成访问密钥？旧密钥将立即失效。`)) return
    setBusy(true); setNotice(''); setNewProjectKey('')
    try {
      const data = await callAdmin({ action: 'rotate_activation_project_key', project_id: project.id })
      setNewProjectKey(data.project_key || '')
      setNotice('项目密钥已轮换。请立即复制新密钥，旧密钥已失效。')
    } catch (error) { setNotice(error.message || '密钥轮换失败。') }
    finally { setBusy(false) }
  }

  async function register() {
    if (!captchaToken) { setNotice('请先完成人机验证。'); return }
    setBusy(true)
    setNotice('')
    try {
      if (!username.trim() || password.length < 8) throw new Error('请输入账号和至少 8 位密码。')
      if (username.trim() !== ADMIN_USERNAME) {
        const {response: merchantResponse, data: merchantData} = await fetchJsonWithTimeout(`${SUPABASE_URL}/functions/v1/merchant-login`, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ identity: username.trim().toLowerCase(), password, captcha_proof: captchaToken, ...getAccountDeviceInfo() }) })
        if (!merchantResponse.ok || !merchantData.session?.access_token) throw new Error(merchantData.error || '商家账号或密码不正确。请使用商家平台已注册的账号密码。')
        localStorage.setItem('aerifvx_merchant_session', JSON.stringify(merchantData.session))
        setMerchantSession(merchantData.session)
        setPassword('')
        await loadMerchantAccount(merchantData.session)
        setNotice('商家登录成功，仅显示本商家订单。')
        return
      }
      const {response, data} = await fetchJsonWithTimeout(`${SUPABASE_URL}/functions/v1/developer-auth`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'signup', identity: username.trim(), password, captcha_proof: captchaToken })
      })
      if (!response.ok) throw new Error(data.msg || data.message || data.error_description || '管理员注册失败。')
      setPassword('')
      setNotice(data.message || '注册申请已提交，请打开管理员邮箱完成验证，再返回此处登录。')
    } catch (error) { setNotice(error.message || '注册失败。') }
    finally { setCaptchaToken(''); setCaptchaAttempt(v => v + 1); setBusy(false) }
  }

  async function login() {
    if (!captchaToken) { setNotice('请先完成人机验证。'); return }
    setBusy(true)
    setNotice('')
    try {
      if (!username.trim() || password.length < 8) throw new Error('请输入账号和至少8位密码。')
      if (username.trim() !== ADMIN_USERNAME) {
        const {response: merchantResponse, data: merchantData} = await fetchJsonWithTimeout(`${SUPABASE_URL}/functions/v1/merchant-login`, {
          method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ identity: username.trim().toLowerCase(), password, captcha_proof: captchaToken, ...getAccountDeviceInfo() })
        })
        if (!merchantResponse.ok || !merchantData.session?.access_token) throw new Error(merchantData.error || '商家账号或密码不正确，请使用已注册的商家账号密码。')
        localStorage.setItem('aerifvx_merchant_session', JSON.stringify(merchantData.session))
        setMerchantSession(merchantData.session)
        setPassword('')
        await loadMerchantAccount(merchantData.session)
        setNotice('商家登录成功，仅显示本商家订单。')
        return
      }
      const {response, data} = await fetchJsonWithTimeout(`${SUPABASE_URL}/functions/v1/developer-auth`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', identity: username.trim(), password, captcha_proof: captchaToken })
      })
      const authSession = data.session
      const authUser = data.user || authSession?.user
      if (!response.ok || !authSession?.access_token) throw new Error((data.msg || data.message || data.error_description || data.error || '').toLowerCase().includes('invalid') ? '管理员账户尚未注册，或密码不正确。' : (data.msg || data.message || data.error_description || data.error || '登录失败，请检查账号密码。'))
      if (authUser?.email?.toLowerCase() !== ADMIN_EMAIL || !authUser?.email_confirmed_at) throw new Error('管理员身份验证失败。')
      const nextSession = { ...authSession, user: authUser }
      localStorage.setItem('aerifvx_store_session', JSON.stringify(nextSession))
      setSession(nextSession)
      setPassword('')
      await loadOrders(nextSession)
      loadSecurityOverview(nextSession).catch(() => {})
    } catch (error) {
      setNotice(error.message || '登录失败。')
    } finally {
      setCaptchaToken(''); setCaptchaAttempt(v => v + 1); setBusy(false)
    }
  }

  function pendingPages(activeSession) {
    return allPages(offset => callAdmin({ action: 'list_pending', offset }, activeSession), 'orders')
  }

  function licensePages(activeSession) {
    return allPages(offset => callAdmin({ action: 'list_licenses', secure_keys: true, offset }, activeSession), 'licenses')
  }

  function syncLicenses(rows) {
    const ids = new Set(rows.map(row => row.id))
    setLicenses(rows)
    setRevealedLicenseKeys(keys => Object.fromEntries(Object.entries(keys).filter(([id]) => ids.has(id))))
    const eligible = new Set(rows.filter(row => row.status === 'active' && Date.parse(row.expires_at) > Date.now()).map(row => row.id))
    setSelection(old => old.filter(id => eligible.has(id)))
  }

  function removeOrders(ids) {
    const keep = rows => rows.filter(row => !ids.has(row.id))
    setOrders(keep)
    setOrderHistory(keep)
    setDeliveryPending(keep)
    setExpiryDates(previous => withoutIds(previous, ids))
  }

  async function refreshReviewResults() {
    const results = await Promise.allSettled([
      licensePages(session).then(data => syncLicenses(data.licenses)),
      callAdmin({ action: 'list_order_history' }).then(data => setOrderHistory(data.orders || [])),
      callAdmin({ action: 'list_delivery_pending' }).then(data => setDeliveryPending(data.orders || []))
    ])
    if (results.some(result => result.status === 'rejected')) {
      report('orders', '审核结果已提交，部分列表同步失败，请刷新订单。')
    }
  }

  async function loadOrders(activeSession = session) {
    if (!activeSession?.access_token) return
    setBusy(true)
    const errors = []
    try {
      // All independent admin datasets are requested together. The old flow
      // serialized merchant, activation, maintenance and file queries after
      // the order requests, adding several cross-region round trips to startup.
      const results = await Promise.allSettled([
        callAdmin({ action: 'list_merchants' }, activeSession),
        pendingPages(activeSession),
        licensePages(activeSession),
        callAdmin({ action: 'list_delivery_pending' }, activeSession),
        callAdmin({ action: 'list_order_history' }, activeSession),
        loadActivationProjects(activeSession),
        callAdmin({ action: 'list_maintenance_payments' }, activeSession),
        loadProjectFiles(activeSession),
        loadDeveloperProducts(activeSession)
      ])
      const [merchantResult, orderResult, licenseResult, deliveryResult, historyResult, activationResult, maintenanceResult, filesResult, productsResult] = results

      if (merchantResult.status === 'fulfilled') setMerchants(sortMerchantRows(Array.isArray(merchantResult.value.merchants) ? merchantResult.value.merchants : []))
      else errors.push('商家申请列表：' + (merchantResult.reason?.message || '读取失败'))

      if (orderResult.status === 'fulfilled') setOrders(orderResult.value.orders || [])
      else errors.push('待审核订单：' + (orderResult.reason?.message || '读取失败'))

      if (licenseResult.status === 'fulfilled') syncLicenses(licenseResult.value.licenses || [])
      else errors.push('授权列表：' + (licenseResult.reason?.message || '读取失败'))

      if (deliveryResult.status === 'fulfilled') setDeliveryPending(deliveryResult.value.orders || [])
      else errors.push('待交付订单：' + (deliveryResult.reason?.message || '读取失败'))

      if (historyResult.status === 'fulfilled') setOrderHistory(historyResult.value.orders || [])
      else errors.push('历史订单：' + (historyResult.reason?.message || '读取失败'))

      if (activationResult.status === 'rejected') errors.push('激活项目：' + (activationResult.reason?.message || '读取失败'))
      if (maintenanceResult.status === 'fulfilled') setMaintenancePayments(maintenanceResult.value.payments || [])
      else errors.push('维护费申请：' + (maintenanceResult.reason?.message || '读取失败'))
      if (filesResult.status === 'rejected') errors.push('项目文件：' + (filesResult.reason?.message || '读取失败'))
      if (productsResult.status === 'rejected') errors.push('开发商商品目录：' + (productsResult.reason?.message || '读取失败'))

      if (errors.length) setNotice('管理界面已加载，部分数据暂不可用：' + errors.join('；'))
      else setNotice('管理界面已加载：商家申请、订单、授权、维护费及项目文件均已同步。')
    } catch (error) {
      setNotice(error.message || '管理数据读取失败。')
      if (/管理员|登录|验证|expired|JWT/i.test(error.message || '')) {
        localStorage.removeItem('aerifvx_store_session')
        setSession(null)
      }
    } finally {
      setBusy(false)
    }
  }

  async function reviewMerchant(merchant, status) {
    const label = status === 'approved' ? '通过' : status === 'rejected' ? '拒绝' : '暂停';
    const note = window.prompt('请填写商家审核意见（' + label + '）', status === 'approved' ? '审核通过，店铺已开通。' : '');
    if (note === null) return;
    setBusy(true); setNotice('');
    try {
      await callAdmin({ action: 'review_merchant', merchant_id: merchant.id, status, review_note: note });
      setNotice('已将商家「' + merchant.store_name + '」设置为：' + label + '。');
      const data = await callAdmin({ action: 'list_merchants' }, session);
      setMerchants(sortMerchantRows(data.merchants || []));
    } catch (error) { setNotice(error.message || '商家审核失败。'); }
    finally { setBusy(false); }
  }
  async function merchantRevokeLicense(license) {
    const reason = window.prompt('请填写封禁该卡密的原因（至少3个字符）。', '违反店铺授权使用规则')
    if (reason === null) return
    if (reason.trim().length < 3) { setNotice('封禁原因至少需要3个字符。'); return }
    setBusy(true); setNotice('')
    try {
      await callMerchant({ action: 'merchant_revoke_license', license_id: license.id, reason: reason.trim() })
      setMerchantLicenses(items => items.map(item => item.id === license.id ? { ...item, status: 'revoked', revocation_reason: reason.trim(), revoked_at: new Date().toISOString() } : item))
      setNotice('该卡密已封禁，中央授权验证将拒绝后续使用。')
    } catch (error) { setNotice(error.message || '卡密封禁失败。') }
    finally { setBusy(false) }
  }

  async function setMerchantBan(merchant, banned) {
    const reason = banned ? window.prompt('请填写封禁店铺的原因（至少3个字符）。', '违反 AeRifvX 商家平台规则') : ''
    if (banned && reason === null) return
    if (banned && reason.trim().length < 3) { setNotice('封禁原因至少需要3个字符。'); return }
    if (!banned && !window.confirm('确定解除「' + merchant.store_name + '」的店铺封禁？将按原维护费有效期判断是否恢复接单。')) return
    setBusy(true); setNotice('')
    try {
      await callAdmin({ action: 'set_merchant_ban', merchant_id: merchant.id, banned, reason: reason || '' })
      const latest = await callAdmin({ action: 'list_merchants' }, session)
      setMerchants(sortMerchantRows(latest.merchants || []))
      setNotice(banned ? '店铺已封禁：公开店铺和新订单入口已关闭。' : '店铺封禁已解除；服务器是否恢复由维护费有效期决定。')
    } catch (error) { setNotice(error.message || '店铺封禁状态更新失败。') }
    finally { setBusy(false) }
  }

  async function runBatch(area, operation, items, label, onSuccess, reason) {
    if (busy || !items.length) return
    setBusy(true)
    setNotice('')
    let processed = 0
    report(area, '正在' + label + '，共 ' + items.length + ' 条…')
    try {
      await processGroups(items, operation === 'approve' ? 15 : 50,
        group => callAdmin({ action: 'process_admin_batch', operation, items: group, reason }),
        ids => {
          onSuccess(ids)
          processed += ids.size
          report(area, label + '已完成 ' + processed + ' / ' + items.length)
        })
      report(area, label + '成功 ' + processed + ' 条。' +
        (processed < items.length ? '另有 ' + (items.length - processed) + ' 条未处理，请刷新核对或单独处理。' : ''))
    } catch (error) {
      report(area, '已确认成功 ' + processed + ' 条，其余结果待核实。请先刷新，避免重复提交。' +
        (error.message?.includes('超时') ? '' : error.message))
    } finally {
      if (operation === 'acknowledge') void loadSecurityOverview(session, true)
      if (operation === 'approve' && processed) await refreshReviewResults()
      setBusy(false)
    }
  }

  function acknowledgeEndpoints() {
    const items = openEndpoints.map(({ id }) => ({ id }))
    if (!window.confirm('确认处理当前 ' + items.length + ' 条限流事件？处理后将移出待办，趋势统计及防护规则保持不变。')) return
    return runBatch('events', 'acknowledge', items, '确认处理', dismissEndpoints)
  }

  function approveAll() {
    const { items, missingDates } = review
    const amount = (items.reduce((sum, item) => sum + Number(item.amount_cents), 0) / 100).toFixed(2)
    const skip = missingDates ? '另有 ' + missingDates + ' 笔需填写有效结束日期，本次跳过。\n' : ''
    if (!window.confirm('确认通过开发商和商家共 ' + items.length + ' 笔付款审核，合计 ¥' + amount +
      '？\n' + skip + '请逐笔核实实际到账，已清理订单的支付单号无法查重。确认后将按商品规则发卡或进入交付流程。')) return
    return runBatch('orders', 'approve', items, '审核通过', ids => {
      setOrders(rows => rows.filter(order => !ids.has(order.id)))
      setExpiryDates(dates => withoutIds(dates, ids))
    })
  }

  function revokeGroup() {
    const ids = selection.length ? selectedIds : validIds
    if (!ids.length) return
    const scope = selection.length ? '已选的 ' : '全站全部 '
    const reason = window.prompt('确认封禁' + scope + ids.length + ' 张有效卡密？封禁后将停止授权。请输入至少 3 个字符的原因。', '')
    if (reason === null) return
    if (reason.trim().length < 3) { report('licenses', '请填写至少 3 个字符的封禁原因。'); return }
    const note = reason.trim().slice(0, 500)
    return runBatch('licenses', 'revoke', ids.map(id => ({ id })), '封禁卡密', done => {
      setLicenses(rows => rows.map(row => done.has(row.id) ? {
        ...row, status: 'revoked', revoked_at: new Date().toISOString(), revocation_reason: note, revoked_by_type: 'developer'
      } : row))
      setSelection(old => old.filter(id => !done.has(id)))
      setRevealedLicenseKeys(keys => withoutIds(keys, done))
    }, note)
  }

  async function confirmPaid(order) {
    const variableExpiry = ['zzz_season', 'genshin_season', 'yihuan_version', 'silvercity_version'].includes(order.product_id)
    const expiryDate = expiryDates[order.id] || ''
    if (variableExpiry && !expiryDate) { setNotice('请先填写该赛季 / 版本的实际结束日期。'); return }
    const expiresAt = variableExpiry ? new Date(`${expiryDate}T23:59:59`).toISOString() : null
    const amount = (order.amount_cents / 100).toFixed(2)
    if (!window.confirm(`请先在微信/支付宝账单中核实真实到账。确认到账 ¥${amount}（订单 ${order.id}）后，系统将按商品已识别的授权模式处理：商家原有授权不重复发卡，已完成中央授权适配的商品才签发 AeRifvX 密钥。继续？`)) return
    setBusy(true)
    setNotice('')
    try {
      const data = await callAdmin({ action: 'confirm_paid', order_id: order.id, ...(expiresAt ? { expires_at: expiresAt } : {}) })
      const result = data.result
      if (result.delivery_status === 'awaiting_integration') {
        setNotice(`已核实到账，但该商品尚未完成中央授权适配与隔离构建。订单已标记为付款完成、交付待处理；暂不开放下载，也未错误签发密钥。商品：${result.game}。`)
      } else if (result.delivery_status === 'awaiting_review') {
        setNotice(`已核实到账，但商品授权模式仍需人工确认。订单已标记为付款完成、交付待处理；暂不开放下载。商品：${result.game}。`)
      } else if (result.authorization_mode === 'merchant') {
        setNotice(`已核验到账并完成付款审核。该商品保留商家原有卡密/授权机制，未重复签发 AeRifvX 密钥；运行文件已开放下载。商品：${result.game}。`)
      } else {
        setNotice(`已核验并发放 AeRifvX 授权密钥。密钥：${result.license_key}；游戏：${result.game}；到期：${new Date(result.expires_at).toLocaleString()}`)
      }
      removeOrders(new Set([order.id]))
      await refreshReviewResults()
    } catch (error) {
      setNotice(error.message || '付款核验/授权处理失败。')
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
      removeOrders(new Set([order.id]))
      setNotice('已拒绝该笔付款审核。')
      await refreshReviewResults()
    } catch (error) {
      setNotice(error.message || '拒绝操作失败。')
    } finally {
      setBusy(false)
    }
  }

  function isArchivableOrder(order) {
    return order.payment_status === 'cancelled' || order.payment_review_status === 'rejected' ||
      (order.payment_review_status === 'approved' && !['awaiting_integration', 'awaiting_review', 'failed'].includes(order.delivery_status))
  }

  async function archiveAllPendingOrders(merchantMode = false) {
    const pending = (merchantMode ? merchantOrders : orders)
      .filter(order => order.payment_status === 'pending' && order.payment_review_status === 'not_submitted')
    const scope = merchantMode ? '本店' : '开发商及商家'
    if (!pending.length || !window.confirm('归档' + scope + '的 ' + pending.length + ' 条尚未提交付款审核的订单？归档后从列表移除。若买家随后提交支付单号，订单将重新进入审核。')) return
    setBusy(true)
    setNotice('')
    try {
      const count = await processGroups(pending, 100, group => {
        const order_ids = group.map(order => order.id)
        return merchantMode
          ? callMerchant({ action: 'merchant_archive_all_pending_orders', order_ids })
          : callAdmin({ action: 'archive_all_pending_orders', order_ids })
      }, ids => {
        if (merchantMode) setMerchantOrders(rows => rows.filter(row => !ids.has(row.id)))
        else removeOrders(ids)
      }, 'archived_ids')
      const message = '已归档 ' + count + ' 条未提交审核订单。' + (count < pending.length ? '其余订单状态有变化，请刷新核对。' : '')
      if (merchantMode) setNotice(message)
      else report('orders', message)
    } catch (error) {
      const message = '归档结果待核实，请刷新订单。' + error.message
      if (merchantMode) setNotice(message)
      else report('orders', message)
    } finally { setBusy(false) }
  }

  async function archiveOrder(order, merchantMode = false) {
    if (!isArchivableOrder(order)) { setNotice('该订单仍处于审核或交付流程，暂不能归档。'); return }
    if (!window.confirm('将订单 ' + order.id + ' 从历史记录列表删除？系统会安全归档原记录，不会删除付款审核和授权关联数据。')) return
    setBusy(true); setNotice('')
    try {
      if (merchantMode) {
        await callMerchant({ action: 'merchant_archive_order', order_id: order.id })
        setMerchantOrders(rows => rows.filter(row => row.id !== order.id))
      } else {
        await callAdmin({ action: 'archive_order', order_id: order.id })
        removeOrders(new Set([order.id]))
      }
      setNotice('历史记录已从当前列表删除并安全归档，原始业务关联数据保留。')
    } catch (error) { setNotice(error.message || '归档失败。') }
    finally { setBusy(false) }
  }

  async function restoreMerchantLicense(license) {
    if (!window.confirm('确定解除该卡密的封禁？仅未过期的卡密可以恢复使用。')) return
    setBusy(true); setNotice('')
    try {
      await callMerchant({ action: 'merchant_restore_license', license_id: license.id })
      setMerchantLicenses(items => items.map(item => item.id === license.id ? { ...item, status: 'active', revoked_at: null, revocation_reason: null } : item))
      setNotice('卡密封禁已解除。')
    } catch (error) { setNotice(error.message || '解除卡密封禁失败。') }
    finally { setBusy(false) }
  }

  async function revealDeveloperLicenseKey(license) {
    if (revealedLicenseKeys[license.id]) return
    setBusy(true); setNotice('')
    try {
      const result = await callAdmin({ action: 'reveal_license_key', license_id: license.id })
      if (!result?.license_key) throw new Error('该授权密钥暂不可读取。')
      setRevealedLicenseKeys(items => ({ ...items, [license.id]: result.license_key }))
      setNotice('已按需读取该授权密钥；本次读取已记录审计日志。')
    } catch (error) { setNotice(error.message || '读取授权密钥失败。') }
    finally { setBusy(false) }
  }

  async function restoreDeveloperLicense(license) {
    if (!window.confirm('确定解除该卡密的封禁？仅未过期的卡密可以恢复使用。')) return
    setBusy(true); setNotice('')
    try {
      await callAdmin({ action: 'restore_license', license_id: license.id })
      setLicenses(items => items.map(item => item.id === license.id ? { ...item, status: 'active', revoked_at: null, revocation_reason: null } : item))
      setNotice('卡密封禁已解除。')
    } catch (error) { setNotice(error.message || '解除卡密封禁失败。') }
    finally { setBusy(false) }
  }

  async function revokeLicense(license) {
    const reason = window.prompt('请填写封禁该卡密的原因（至少3个字符）。', '违反 AeRifvX 授权使用规则')
    if (reason === null) return
    if (reason.trim().length < 3) { setNotice('封禁原因至少需要3个字符。'); return }
    setBusy(true); setNotice('')
    try {
      await callAdmin({ action: 'revoke_license', license_id: license.id, reason: reason.trim() })
      setLicenses(items => items.map(item => item.id === license.id ? { ...item, status: 'revoked', revocation_reason: reason.trim(), revoked_at: new Date().toISOString() } : item))
      setSelection(old => old.filter(id => id !== license.id))
      setRevealedLicenseKeys(keys => withoutIds(keys, new Set([license.id])))
      setNotice('卡密已封禁，中央授权验证将拒绝后续使用。')
    } catch (error) { setNotice(error.message || '卡密封禁失败。') }
    finally { setBusy(false) }
  }

  function logout() {
    // 清除管理员本地会话及页面中可能残留的敏感数据。
    localStorage.removeItem('aerifvx_store_session')
    setSession(null)
    setOrders([])
    setOrderHistory([])
    setDeliveryPending([])
    setMerchants([])
    setLicenses([])
    setRevealedLicenseKeys({})
    securityRequestRef.current++
    handledEvents.current.clear()
    setSecurityOverview(null)
    setFeedback({})
    setSelection([])
    setExpiryDates({})
    setPassword('')
    setCaptchaToken('')
    setNotice('')
    // 管理员退出后直接回到官网首页，不在后台路由展示登录密码表单。
    window.location.hash = '#/'
  }

  useEffect(() => {
    if (session?.access_token) {
      loadOrders(session)
      loadSecurityOverview(session)
    } else if (merchantSession?.access_token) loadMerchantAccount(merchantSession).catch(error => setNotice(error.message || '商家账户读取失败'))
  }, [])

  useEffect(() => {
    if (!session?.access_token) return undefined
    // Keep the security dashboard fresh while visible; avoid background polling
    // when the administrator has switched tabs or minimized the browser.
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') loadSecurityOverview(session, true)
    }
    const timer = window.setInterval(refreshWhenVisible, 60000)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
    }
  }, [session?.access_token])

  // A local clock never authorizes deletion. Once a license reaches its displayed
  // end time, confirm disappearance on the server before dropping related cards.
  useEffect(() => {
    if (busy || !session?.access_token || !licenses.length) return
    let cancelled = false
    let checking = false
    async function reconcileExpired() {
      if (checking || document.visibilityState !== 'visible') return
      const expired = licenses.filter(row => Date.parse(row.expires_at) <= Date.now())
      if (!expired.length) return
      checking = true
      try {
        const latest = await licensePages(session)
        if (cancelled) return
        const remaining = new Set(latest.licenses.map(row => row.id))
        const removed = expired.filter(row => !remaining.has(row.id))
        if (removed.length) {
          removeOrders(new Set(removed.map(row => row.order_id)))
          syncLicenses(latest.licenses)
        }
      } catch { /* Keep the previous snapshot until the next visible check. */ }
      finally { checking = false }
    }
    const timer = window.setInterval(reconcileExpired, 60000)
    document.addEventListener('visibilitychange', reconcileExpired)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', reconcileExpired)
    }
  }, [session?.access_token, busy, licenses])

  if (!session?.access_token && merchantSession?.access_token) {
    const trialRunning = !!maintenance?.server_enabled && !!maintenance?.server_expires_at && new Date(maintenance.server_expires_at).getTime() > Date.now()
    const active = !!maintenance?.active
    const latest = maintenance?.latest_payment
    return (
      <section className="section merchant-admin-review"><div className="container" style={{maxWidth:900}}>
        <div className="store-admin-theme-bar"><StoreThemeToggle /></div>
        <span className="index-no">AERIFVX / MERCHANT ADMIN ACCESS</span>
        <h1 className="display-m">商家订单管理</h1>
        <p className="muted">当前账号：{merchantProfile?.username || merchantProfile?.email || '商家'} · 仅显示本商家订单。</p>
        <div className="store-account">
          <div className="auth-actions">
            <button className="btn btn--ghost" disabled={busy} onClick={() => loadMerchantAccount()}>刷新</button>
            <button className="btn btn--primary" onClick={() => { window.location.hash = '#/game-store-merchant' }}>店铺配置 / 收款码 ↗</button>
            <button className="btn btn--ghost" onClick={() => { localStorage.removeItem('aerifvx_merchant_session'); localStorage.removeItem('aerifvx_store_session'); setMerchantSession(null); setMerchantProfile(null); setMerchantOrders([]); setMaintenance(null); window.dispatchEvent(new Event('aerifvx-merchant-session')); window.location.hash = '#/'; }}>退出登录</button>
          </div>
          <h3>{merchantProfile?.store_name || '商家平台'}</h3>
          <div className={active ? 'merchant-status status-approved' : 'merchant-status status-suspended'}>
            <strong>{merchantProfile?.status === 'pending' ? '入驻审核中 · 账号可正常登录和配置' : merchantProfile?.status === 'rejected' ? '入驻申请未通过' : merchantProfile?.status === 'suspended' ? '店铺已暂停，请联系开发商' : active ? '服务器运行中' : '服务器维护欠费，已被开发商暂停服务'}</strong>
            <p>维护费用：¥6.45 / 24小时</p><p>当前剩余额度：{<MaintenanceQuotaCountdown credits={maintenance?.credits} fetchedAt={maintenanceFetchedAt}/>}</p>
            <p>{maintenance?.server_expires_at ? (trialRunning ? '服务到期时间：' : '服务器到期时间：') + new Date(maintenance.server_expires_at).toLocaleString() : '服务器尚未开通或已到期'}</p>
            {merchantProfile?.status === 'approved' && !trialRunning && <p className="store-note">商家服务器维护欠费，已被开发商暂停服务。请完成维护费续缴并等待开发商核实到账。</p>}
          </div>
          {merchantProfile?.status === 'approved' && <div className="merchant-manage-block">
            <h3>缴纳服务器维护费</h3>
            <p className="store-note">自主购买维护时间：¥6.45 / 24小时。选择天数后自动计算金额，审核通过后累计到现有维护期限。</p>
            <div className="maintenance-purchase-control"><div className="maintenance-purchase-heading"><span>选择购买时长（按小时）</span><strong>{maintenanceHours.toLocaleString()} 小时 · ¥{(Math.floor((maintenanceHours*645+12)/24)/100).toFixed(2)}</strong></div><input aria-label="购买服务器维护小时数" type="range" min="1" max="87600" step="1" value={maintenanceHours} onChange={e=>setMaintenanceHours(Number(e.target.value))}/><div className="maintenance-range-ends"><span>1小时 · ¥0.27</span><span>10年 / 87,600小时 · ¥23,542.50</span></div><div className="maintenance-gift-preview"><span>预计增加</span><strong>{Math.floor(maintenanceHours/24)} 天 {maintenanceHours%24} 小时</strong><span>¥{(Math.floor((maintenanceHours*645+12)/24)/100).toFixed(2)}</span></div></div>
            <div className="merchant-qr-grid">
              <div><strong>开发商微信收款码</strong><img src="https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/wechat-qr.png" alt="开发商微信收款码" style={{width:'100%',maxWidth:220}} /></div>
              <div><strong>开发商支付宝收款码</strong><img src="https://raw.githubusercontent.com/zhengqing634-source/cuimop/main/alipay-qr.jpg" alt="开发商支付宝收款码" style={{width:'100%',maxWidth:220}} /></div>
            </div>
            {latest?.status === 'pending' ? <p className="store-message">维护费申请审核中，请勿重复提交。</p> : <>
              <label className="store-label">付款方式</label>
              <select className="store-input" value={maintenanceMethod} onChange={e=>setMaintenanceMethod(e.target.value)}><option value="wechat">微信支付</option><option value="alipay">支付宝</option></select>
              <label className="store-label">支付工具订单号</label>
              <input className="store-input" value={maintenanceReference} onChange={e=>setMaintenanceReference(e.target.value)} placeholder="填写微信 / 支付宝交易订单号" />
              <button className="btn btn--primary" disabled={busy || maintenanceReference.trim().length<4} onClick={submitMaintenancePayment}>提交维护费审核（¥{(Math.floor((maintenanceHours*645+12)/24)/100).toFixed(2)}）</button>
            </>}
            {latest?.status === 'rejected' && <p className="store-note">上次申请未通过，请核对到账后重新提交。</p>}
          </div>}
          <details className="admin-section-accordion">
            <summary><strong>本商家订单</strong><span>全部订单统一展开 · 默认收起，点击展开</span></summary>
            <div className="admin-section-accordion-body">
<div className="auth-actions" style={{justifyContent:'space-between',alignItems:'center',marginTop:'2rem'}}>
            <h3 style={{margin:0}}>本商家订单</h3>
            <button className="btn btn--ghost admin-archive-button" type="button" disabled={busy || !merchantOrders.some(order => order.payment_status === 'pending' && order.payment_review_status === 'not_submitted')} onClick={() => archiveAllPendingOrders(true)}>归档本店未提交审核订单</button>
          </div>
          {merchantOrders.length ? merchantOrders.map(order => <article className="admin-order-accordion" key={order.id}>
            <div className="admin-order-row-heading"><strong>{order.selected_game} · {order.product_id} · ¥{(order.amount_cents/100).toFixed(2)}</strong><span>{order.payment_review_status==='pending'?<LoadingIndicator label="审核中" variant="inline" />:order.payment_review_status==='approved'?'已通过':order.payment_review_status==='rejected'?'已拒绝':order.payment_status==='cancelled'?'已取消':'等待付款'} · 点击展开</span></div>
            <div className="admin-order-expanded">
              <small>订单：{order.id}</small><small>客户：{order.customer_email}</small>
              <small>支付订单号：{order.payment_reference || '尚未提交'}</small>
              <small>支付方式：{order.payment_method==='alipay'?'支付宝':'微信支付'}</small>
              <small>状态：{order.payment_review_status==='pending'?'审核中':order.payment_review_status==='approved'?'已通过':order.payment_review_status==='rejected'?'已拒绝':'等待付款'}</small>
              <small>创建：{new Date(order.created_at).toLocaleString()}</small>
              {isArchivableOrder(order) && <button className="btn btn--ghost admin-archive-button" disabled={busy} onClick={()=>archiveOrder(order,true)}>删除历史记录</button>}
            </div>
          </article>) : <p className="muted">暂无本店订单。</p>}
          
            </div>
          </details>

          <details className="admin-section-accordion">
            <summary><strong>本店卡密管理</strong><span>全部授权统一展开 · 默认收起，点击展开</span></summary>
            <div className="admin-section-accordion-body">
<h3 style={{marginTop:'2rem'}}>本店卡密管理</h3>
          <p className="store-note">仅显示本店订单签发的 AeRifvX 中央授权卡密。封禁后，中央授权验证会立即拒绝该卡密。</p>
          {merchantLicenses.length ? merchantLicenses.map(license => <article className="admin-order-accordion" key={license.id}>
            <div className="admin-order-row-heading"><strong>{license.game} · {license.status==='revoked'?'已封禁':new Date(license.expires_at).getTime()<=Date.now()?'已过期':new Date(license.starts_at).getTime()>Date.now()?'尚未生效':license.status==='active'?'正常使用':license.status}</strong><span>{license.customer_email} · 到期 {new Date(license.expires_at).toLocaleDateString()} · 点击展开 / 收起</span></div>
            <div className="admin-order-expanded">
              <small>客户：{license.customer_email}</small><code style={{overflowWrap:'anywhere'}}>{license.license_key || '密钥暂不可读取'}</code>
              <small>有效期至：{new Date(license.expires_at).toLocaleString()}</small>
              {license.revocation_reason && <small>封禁原因：{license.revocation_reason}</small>}
              {license.status==='active' && new Date(license.expires_at).getTime()>Date.now() && <button className="btn btn--ghost admin-reject-button" disabled={busy} onClick={()=>merchantRevokeLicense(license)}>封禁此卡密</button>}
              {license.status==='revoked' && <button className="btn btn--primary" disabled={busy} onClick={()=>restoreMerchantLicense(license)}>解除封禁</button>}
            </div>
          </article>) : <p className="muted">暂无本店中央授权卡密。</p>}

            </div>
          </details>

                    {!active && <p className="store-note">服务器维护欠费期间暂停接单；你仍可查看历史订单并管理可归档记录。</p>}
        </div>
        {notice && <p className="store-message" role="status">{notice}</p>}
      </div></section>
    )
  }

  return (
    <section className="section developer-admin-legacy arx-review-ambient">
      {maintenanceGiftFeedback && typeof document !== 'undefined' && createPortal(
        <div className="store-v2-modal-backdrop arx-quick-payment-backdrop arx-maintenance-gift-backdrop" role="presentation" onClick={() => { if (!busy) setMaintenanceGiftFeedback(null) }}>
          <section className="store-v2-payment-modal arx-quick-payment-card arx-maintenance-gift-dialog" role="dialog" aria-modal="true" aria-labelledby="maintenance-gift-dialog-title" onClick={event => event.stopPropagation()}>
            <div className="arx-maintenance-gift-dialog__icon" aria-hidden="true">{maintenanceGiftFeedback.status === 'success' ? '✓' : maintenanceGiftFeedback.status === 'error' ? '!' : <span className="arx-maintenance-gift-dialog__spinner" />}</div>
            <h2 id="maintenance-gift-dialog-title">{maintenanceGiftFeedback.title}</h2>
            {maintenanceGiftFeedback.status === 'loading' ? <LoadingIndicator label="正在为商家增加维护额度，请稍候" variant="fluent-bar" /> : (
              <>
                {maintenanceGiftFeedback.status === 'success' && <div className="arx-maintenance-gift-dialog__summary"><span>赠送店铺</span><strong>{maintenanceGiftFeedback.merchant}</strong><span>本次赠送额度</span><strong>{maintenanceGiftFeedback.hours?.toLocaleString()} 小时（{Math.floor(maintenanceGiftFeedback.hours / 24)} 天）</strong></div>}
                <p>{maintenanceGiftFeedback.message}</p>
                <button className="btn btn--primary" type="button" onClick={() => setMaintenanceGiftFeedback(null)}>我知道了</button>
              </>
            )}
          </section>
        </div>,
        document.body
      )}

      <div className="container developer-admin-container">
        <div className="store-admin-theme-bar"><StoreThemeToggle /></div>
        <span className="index-no">AERIFVX / STORE ADMIN</span>
        <h1 className="display-m">商城订单审核</h1>
        <p className="muted">管理员或商家均可登录。商家登录后仅能查看本商家订单；管理员可审核全部订单与维护费。</p>

        {!session ? (
          <div className="store-account">
            <label className="store-label" htmlFor="admin-username">管理员 / 商家账号</label>
            <input id="admin-username" className="store-input" type="text" value={username} onChange={event => setUsername(event.target.value)} autoComplete="username" />
            <label className="store-label" htmlFor="admin-password">密码</label>
            <input id="admin-password" className="store-input" type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" />
            <TurnstileCaptcha key={captchaAttempt} onToken={setCaptchaToken} fallbackSupported={false} />
            <div className="auth-actions">
              <button className="btn btn--primary" disabled={busy || !password || !username.trim()} onClick={login}>{busy ? <LoadingIndicator label="正在验证登录" variant="inline" /> : '登录'}</button>
              <button className="btn btn--ghost" disabled={busy || !password || username.trim() !== ADMIN_USERNAME || !captchaToken} onClick={register}>首次注册管理员</button>
            </div>
            {busy && <LoadingIndicator label="正在验证身份并获取管理数据…" variant="bar" />}
            <p className="store-note">商家直接使用商家入驻平台已注册的账号密码登录，无需再次注册。管理员使用原管理员账号密码登录。商家登录后仅显示本店订单与维护费页面。</p>
          </div>
        ) : (
          <div className="store-account">
            <div className="auth-actions">
              <button className="btn btn--ghost" disabled={busy} onClick={() => loadOrders()}>{busy ? <LoadingIndicator label="刷新中" variant="inline" /> : '刷新订单'}</button>
              <button className="btn btn--primary store-go-download" type="button" onClick={() => document.getElementById('developer-project-downloads')?.scrollIntoView({behavior:'smooth',block:'start'})}>前往下载 ↓</button>
              <button className="btn btn--ghost" disabled={busy} onClick={logout}>退出登录</button>
            </div>

            <div className="admin-progress-slot">
              {busy && <LoadingIndicator label="正在处理管理数据…" variant="bar" />}
            </div>
            <ReviewWorkspace>
            <details className="admin-section-accordion" open>
              <summary><strong>🛡️ AeRifvX Shield 安全中心</strong><span>异常检测 · 自动封禁 · IP 黑名单 · 管理员操作</span></summary>
              <div className="admin-section-accordion-body" style={{display:'grid',gap:'1rem'}}>
                <div className="auth-actions" style={{justifyContent:'space-between',alignItems:'center'}}>
                  <div>
                    <strong>安全等级：{securityOverview?.alert_level === 'high' ? '高危' : securityOverview?.alert_level === 'warning' ? '警戒' : securityOverview?.alert_level === 'normal' ? '正常' : securityLoadError ? '读取失败' : '读取中'}</strong>
                    {securityLoading && !securityOverview && <LoadingIndicator label="正在读取安全状态…" variant="inline" />}
                    {securityLoadError && <div className="store-note" role="alert" style={{color:'var(--danger, #b42318)',margin:'.35rem 0'}}>{securityLoadError} <button className="btn btn--ghost" type="button" onClick={() => loadSecurityOverview()} disabled={securityLoading}>重新读取</button></div>}
                    <p className="store-note" style={{margin:'.25rem 0'}}>紧急保护模式：{!securityOverview ? (securityLoadError ? '状态未知（读取失败）' : '读取中…') : securityOverview.emergency_mode ? '已开启（严格阈值）' : '关闭（正常阈值）'}</p>
                    <strong>近 24 小时异常封锁：{securityOverview?.events_24h ?? '—'}</strong>
                    <p className="store-note" style={{margin:'.25rem 0'}}>当前有效封锁：{securityOverview?.active_blocks ?? '—'} · 永久黑名单：{securityOverview?.blacklisted_count ?? '—'} · 近 24 小时接口限流事件：{securityOverview?.endpoint_events_24h ?? '—'} · 仅显示匿名来源指纹，不展示原始 IP。</p>
                  </div>
                  <div className="auth-actions" style={{gap:'.5rem',flexWrap:'wrap'}}>
                    <button className="btn btn--ghost" type="button" disabled={busy || securityLoading || !securityOverview} onClick={() => setSecurityEmergencyMode(!securityOverview?.emergency_mode)}>{securityOverview?.emergency_mode ? '关闭紧急保护' : '开启紧急保护'}</button>
                    <button className="btn btn--ghost" type="button" disabled={securityLoading || busy} onClick={() => loadSecurityOverview()}>{securityLoading ? <LoadingIndicator label="刷新中" variant="inline" /> : '刷新安全数据'}</button>
                  </div>
                </div>
                {securityOverview?.emergency_mode && securityOverview?.alert_level === 'normal' && (
                  <section className="admin-order-accordion" style={{borderColor:'var(--hairline)'}} aria-live="polite">
                    <strong>保护恢复建议</strong>
                    <p className="store-note">最近 24 小时未检测到限流或有效封锁事件。若已确认业务恢复正常，可以关闭紧急保护，恢复常规阈值；系统不会自动关闭，以免在攻击间歇期过早放宽防护。</p>
                    <button className="btn btn--primary" type="button" disabled={busy || securityLoading} onClick={() => setSecurityEmergencyMode(false)}>确认恢复正常保护</button>
                  </section>
                )}
                <section className="admin-order-accordion" aria-label="近24小时安全事件趋势">
                  <div className="admin-order-row-heading">
                    <strong>近 24 小时安全事件趋势</strong>
                    <span>按小时统计 · 每 60 秒自动刷新</span>
                  </div>
                  <p className="store-note" style={{margin:'.5rem 0'}}>柱状图展示每小时异常封锁与接口限流记录；记录代表触发阈值，不等同于已确认攻击。</p>
                  <div style={{display:'flex',gap:'1rem',flexWrap:'wrap',marginBottom:'.55rem',fontSize:'.75rem'}}>
                    <span style={{display:'inline-flex',alignItems:'center',gap:'.35rem'}}><i aria-hidden="true" style={{width:9,height:9,borderRadius:3,background:'#75a9f5',display:'inline-block'}} />异常封锁</span>
                    <span style={{display:'inline-flex',alignItems:'center',gap:'.35rem'}}><i aria-hidden="true" style={{width:9,height:9,borderRadius:3,background:'#54c6ad',display:'inline-block'}} />接口限流</span>
                  </div>
                  {securityTrend.length ? (
                    <div style={{display:'flex',alignItems:'stretch',gap:'.35rem',height:104,overflowX:'auto',padding:'.25rem 0'}}>
                      {securityTrend.map((bucket,index) => {
                        const threat = Number(bucket.threat_count || 0)
                        const endpoint = Number(bucket.endpoint_count || 0)
                        const threatHeight = threat ? Math.max(2, threat / securityTrendMax * 72) : 0
                        const endpointHeight = endpoint ? Math.max(2, endpoint / securityTrendMax * 72) : 0
                        const date = new Date(bucket.hour)
                        const hour = date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})
                        return (
                          <div key={bucket.hour} title={`${date.toLocaleString()} · 异常封锁 ${threat} · 接口限流 ${endpoint}`} style={{flex:'1 0 9px',minWidth:9,display:'flex',flexDirection:'column',justifyContent:'flex-end',alignItems:'center',gap:'.25rem'}}>
                            <div style={{height:76,width:'100%',display:'flex',flexDirection:'column',justifyContent:'flex-end',alignItems:'stretch',gap:2}}>
                              {endpointHeight > 0 && <span style={{height:`${endpointHeight}px`,borderRadius:3,background:'#54c6ad',display:'block'}} />}
                              {threatHeight > 0 && <span style={{height:`${threatHeight}px`,borderRadius:3,background:'#75a9f5',display:'block'}} />}
                            </div>
                            <small style={{fontSize:'.62rem',color:'var(--text-muted)',whiteSpace:'nowrap'}}>{index % 6 === 0 ? hour : ''}</small>
                          </div>
                        )
                      })}
                    </div>
                  ) : <p className="muted">暂无趋势数据，刷新后会显示最近 24 小时的逐小时统计。</p>}
                </section>
                {securityOverview?.blocks?.length ? securityOverview.blocks.map(block => (
                  <article key={block.fingerprint_hash} className="admin-order-accordion">
                    <div className="admin-order-row-heading">
                      <strong>{block.is_permanent ? '永久 IP 黑名单' : '自动临时封锁'} · {block.strike_count} 次触发</strong>
                      <span>{block.is_permanent ? '永久拦截 · 需管理员手动解除' : '解除时间 ' + new Date(block.blocked_until).toLocaleString()}</span>
                    </div>
                    <div className="admin-order-expanded">
                      <small>匿名指纹：{block.fingerprint_hash.slice(0,12)}…{block.fingerprint_hash.slice(-8)}</small>
                      <small>原因：{block.reason_code === 'automatic_blacklist' ? '连续多次触发攻击频率阈值，系统自动拉黑' : block.reason_code === 'manual_blacklist' ? '管理员手动加入黑名单' : '请求频率超过安全阈值'}</small>
                      {!block.is_permanent && <button className="btn btn--ghost admin-reject-button" type="button" disabled={busy} onClick={() => blacklistSecurityBlock(block)}>加入永久黑名单</button>}
                      <button className="btn btn--ghost" type="button" disabled={busy} onClick={() => releaseSecurityBlock(block)}>{block.is_permanent ? '解除黑名单' : '解除此来源封锁'}</button>
                    </div>
                  </article>
                )) : <p className="muted">当前没有有效封锁记录。</p>}
                <div className="admin-review-toolbar">
                  <h3>接口分级限流事件</h3>
                  <button className="btn btn--ghost" type="button" disabled={busy || !openEndpoints.length} onClick={acknowledgeEndpoints}>一键处理（{openEndpoints.length}）</button>
                </div>
                {feedback.events && <p className="admin-action-feedback" role="status">{feedback.events}</p>}
                {openEndpoints.length ? openEndpoints.map(event => (
                  <article key={event.id} className="admin-order-accordion">
                    <div className="admin-order-row-heading">
                      <strong>{({activation_license:'授权验证',activation_project:'项目激活',store_order:'订单接口',merchant_portal:'商家管理',merchant_storefront:'商家店铺'})[event.endpoint_category] || event.endpoint_category} · 已触发限流</strong>
                      <span>{new Date(event.occurred_at).toLocaleString()}</span>
                    </div>
                    <div className="admin-order-expanded">
                      <small>匿名指纹：{event.fingerprint_hash.slice(0,12)}…{event.fingerprint_hash.slice(-8)}</small>
                      <small>当前分钟请求数：{event.request_count} · 限制阈值：{event.threshold}</small>
                      <small>处理状态：{event.review_status === 'resolved' ? '已解决' : event.review_status === 'acknowledged' ? '已确认' : '待处理'}{event.review_updated_at ? ' · 更新于 ' + new Date(event.review_updated_at).toLocaleString() : ''}</small>
                      {event.review_note && <small>处理备注：{event.review_note}</small>}
                      <div className="auth-actions" style={{gap:'.4rem',flexWrap:'wrap',marginTop:'.35rem'}}>
                        <button className="btn btn--ghost" type="button" disabled={busy} onClick={() => updateSecurityEventReview('endpoint',event.id,'acknowledged')}>确认处理</button>
                        <button className="btn btn--ghost" type="button" disabled={busy} onClick={() => updateSecurityEventReview('endpoint',event.id,'resolved')}>标记已解决</button>
                      </div>
                    </div>
                  </article>
                )) : <p className="muted">暂无待处理的限流事件。</p>}
                <h3 style={{margin:'1rem 0 0'}}>最近异常事件</h3>
                {securityOverview?.events?.length ? securityOverview.events.map(event => (
                  <article key={event.id} className="admin-order-accordion">
                    <div className="admin-order-row-heading">
                      <strong>{event.event_type === 'ip_rate_limit_block' ? '异常请求频率封锁' : event.event_type}</strong>
                      <span>{new Date(event.occurred_at).toLocaleString()}</span>
                    </div>
                    <div className="admin-order-expanded">
                      <small>匿名指纹：{event.fingerprint_hash.slice(0,12)}…{event.fingerprint_hash.slice(-8)}</small>
                      <small>触发次数：{event.strike_count} · 当前窗口请求数：{event.request_count}</small>
                      <small>{event.details?.automatic_blacklist ? '系统已自动加入永久黑名单' : '封锁期限：' + new Date(event.blocked_until).toLocaleString()}</small>
                      <small>处理状态：{event.review_status === 'resolved' ? '已解决' : event.review_status === 'acknowledged' ? '已确认' : '待处理'}{event.review_updated_at ? ' · 更新于 ' + new Date(event.review_updated_at).toLocaleString() : ''}</small>
                      {event.review_note && <small>处理备注：{event.review_note}</small>}
                      <div className="auth-actions" style={{gap:'.4rem',flexWrap:'wrap',marginTop:'.35rem'}}>
                        <button className="btn btn--ghost" type="button" disabled={busy} onClick={() => updateSecurityEventReview('threat',event.id,'acknowledged')}>确认处理</button>
                        <button className="btn btn--ghost" type="button" disabled={busy} onClick={() => updateSecurityEventReview('threat',event.id,'resolved')}>标记已解决</button>
                        <button className="btn btn--ghost admin-reject-button" type="button" disabled={busy || securityOverview?.blocks?.some(block => block.fingerprint_hash === event.fingerprint_hash && block.is_permanent)} onClick={() => blacklistSecurityBlock({fingerprint_hash:event.fingerprint_hash})}>加入永久黑名单</button>
                      </div>
                    </div>
                  </article>
                )) : <p className="muted">暂无异常封锁事件。正常访问不会显示为攻击事件。</p>}
                <p className="store-note">同一匿名来源在不同分钟窗口连续 3 次超过 IP 请求阈值后，系统会自动加入永久黑名单；管理员也可手动拉黑或解除。黑名单以不可逆向还原的来源指纹执行，不展示原始 IP；共享网络、运营商 NAT 或代理出口可能造成误判，请管理员复核后再手动拉黑。紧急模式仍不替代网络边缘层 DDoS 防护。</p>
                <p className="store-note">注意：这里记录的是触发自动封锁的事件，不代表每条记录都已人工确认属于恶意攻击。管理员解除封锁后，自动限流仍然生效。</p>
              </div>
            </details>

            <details className="admin-section-accordion">
            <summary><strong>订单详情（待核验 + 历史记录）</strong><span>全部订单统一展开 · 默认收起，点击展开</span></summary>
            <div className="admin-section-accordion-body">
<div className="auth-actions" style={{justifyContent:'space-between',alignItems:'center',marginTop:'1.5rem'}}>
              <h3 style={{margin:0}}>待核验订单 · {orders.length} 条</h3>
              <button className="btn btn--primary" type="button" disabled={busy || !review.items.length} onClick={approveAll}>一键全部审核通过（{review.items.length}）</button>
              <button className="btn btn--ghost admin-archive-button" type="button" disabled={busy || !orders.some(order => order.payment_status === 'pending' && order.payment_review_status === 'not_submitted')} onClick={() => archiveAllPendingOrders(false)}>归档未提交审核订单</button>
            </div>
            {review.missingDates > 0 && <p className="store-note">{review.missingDates} 笔赛季或版本订单需先填有效结束日期，暂不计入批量审核。</p>}
            {feedback.orders && <p className="admin-action-feedback" role="status">{feedback.orders}</p>}
            {orders.length ? orders.map(order => (
              <article className="admin-order-accordion" key={order.id}>
            <div className="admin-order-row-heading"><strong>{order.merchant_store_name ? '商家订单 · ' + order.merchant_store_name : '开发商商城订单'} · {order.product_id} · {order.selected_game} · ¥{(order.amount_cents / 100).toFixed(2)}</strong><span>{order.payment_review_status === 'pending' ? <LoadingIndicator label="审核中" variant="inline" /> : order.payment_review_status === 'rejected' ? '已拒绝' : order.payment_review_status === 'approved' ? '已通过' : '等待用户确认付款'}</span></div>
                <div className="admin-order-expanded">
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
                </div>
              </article>
            )) : <p className="muted">当前没有待核验订单。</p>}

            <h3 style={{marginTop:'2rem'}}>历史订单记录 · {orderHistory.length} 条</h3>
            <p className="store-note">归档会从列表移除订单。卡密到期后，对应订单和关联记录将永久删除。</p>
            {orderHistory.length ? orderHistory.map(order => <article className="admin-order-accordion" key={order.id}>
            <div className="admin-order-row-heading"><strong>{order.merchant_store_name ? '商家 · '+order.merchant_store_name : '开发商商城'} · {order.selected_game} · ¥{(order.amount_cents/100).toFixed(2)}</strong><span>{order.payment_status==='cancelled'?'已取消':order.payment_review_status==='rejected'?'已拒绝':'已通过'} · 点击展开</span></div>
              <div className="admin-order-expanded">
                <small>订单：{order.id}</small><small>商品：{order.product_id}</small><small>客户：{order.customer_email}</small>
                <small>支付方式：{order.payment_method==='alipay'?'支付宝':'微信支付'} · 交易号：{order.payment_reference||'未提交'}</small>
                <small>创建：{new Date(order.created_at).toLocaleString()}</small><small>付款：{order.paid_at?new Date(order.paid_at).toLocaleString():'未付款'}</small>
                <small>交付状态：{order.delivery_status||'—'} · {order.delivery_note||''}</small>
                <button className="btn btn--ghost admin-archive-button" disabled={busy} onClick={()=>archiveOrder(order,false)}>删除历史记录</button>
              </div>
            </article>) : <p className="muted">暂无历史订单。</p>}



            </div>
          </details>

            <details className="admin-section-accordion">
            <summary><strong>商家入驻审核 · 待审核 {merchants.filter(item => item.status === 'pending').length} 条</strong><span>全部入驻申请统一展开 · 默认收起，点击展开</span></summary>
            <div className="admin-section-accordion-body">
            <div className="auth-actions" style={{justifyContent:'space-between',alignItems:'center',marginTop:'1rem'}}><h3 style={{margin:0}}>商家申请记录 · {merchants.length} 条</h3><button className="btn btn--ghost" type="button" disabled={busy} onClick={async()=>{setBusy(true);try{const latest=await callAdmin({action:'list_merchants'},session);setMerchants(latest.merchants||[]);setNotice('商家审核列表已从服务器刷新。最新记录：'+(latest.merchants||[]).length+' 条')}catch(e){setNotice(e.message||'刷新商家审核列表失败')}finally{setBusy(false)}}}>刷新审核列表</button></div>
            <p className="store-note">商家注册后默认处于待审核状态。管理员通过后，商家工作台刷新即可显示最新审核结果；拒绝或暂停也会同步显示。</p>
            {merchants.length ? merchants.map(merchant => (
              <article key={merchant.id} style={{ borderTop: '1px solid var(--hairline)', padding: '1rem 0', display: 'grid', gap: '.45rem' }}>
                <strong>{merchant.store_name} · {merchant.status === 'pending' ? '待审核' : merchant.status === 'approved' ? '已通过' : merchant.status === 'rejected' ? '已拒绝' : '已暂停'}</strong>
                <small>登录方式：{merchant.login_mode === 'email_otp' ? '邮箱验证码' : '账号密码'}</small>
                <small>商家账号：{merchant.username || merchant.email || '—'}</small>
                <small>联系方式：{merchant.contact || '未填写'}</small>
                <small>店铺简介：{merchant.description || '未填写'}</small>
                <small>申请时间：{new Date(merchant.created_at).toLocaleString()}</small>
                <small>服务器状态：{merchant.status === 'rejected' || merchant.status === 'suspended' ? '开发商人工暂停' : merchant.server_enabled && merchant.server_expires_at && new Date(merchant.server_expires_at).getTime() > Date.now() ? '运行中 · 剩余维护期至 ' + new Date(merchant.server_expires_at).toLocaleString() : '欠费暂停 · 已被开发商暂停服务'} · 维护费 ¥{((merchant.server_fee_cents || 250) / 100).toFixed(2)} / 24小时</small>
                {merchant.review_note && <small>上次审核意见：{merchant.review_note}</small>}
                <div className="admin-review-actions">
                  <button className="btn btn--primary" disabled={busy || merchant.status === 'approved'} onClick={() => reviewMerchant(merchant, 'approved')}>审核通过 / 开通</button>
                  <button className="btn btn--ghost admin-reject-button" disabled={busy || merchant.status === 'rejected'} onClick={() => reviewMerchant(merchant, 'rejected')}>拒绝入驻</button>
                  <button className="btn btn--ghost" disabled={busy || merchant.status === 'suspended'} onClick={() => reviewMerchant(merchant, 'suspended')}>暂停店铺</button>
                  {merchant.banned_at
                    ? <button className="btn btn--primary" disabled={busy} onClick={() => setMerchantBan(merchant, false)}>解除封禁</button>
                    : <button className="btn btn--ghost admin-reject-button" disabled={busy || merchant.status !== 'approved'} onClick={() => setMerchantBan(merchant, true)}>封禁店铺账号</button>}
                </div>
                {merchant.banned_at && <small>封禁时间：{new Date(merchant.banned_at).toLocaleString()} · 原因：{merchant.ban_reason || '未填写'}</small>}
              </article>
            )) : <p className="muted">暂无商家入驻申请。</p>}
            </div>
          </details>
            <section className="admin-section-accordion">
            <h3>商家服务器维护费审核</h3>
            <p className="store-note">商家自主购买维护费 ¥6.45 / 24小时。核实真实到账后，按申请天数自动累计维护期限。</p>
            {maintenancePayments.length ? maintenancePayments.map(payment => (
              <article key={payment.id} style={{borderTop:'1px solid var(--hairline)',padding:'1rem 0',display:'grid',gap:'.45rem'}}>
                <strong>{payment.store_merchants?.store_name || '商家'} · ¥{(payment.amount_cents/100).toFixed(2)} · {payment.requested_hours ? payment.requested_hours+'小时' : (payment.requested_days||1)+'天（旧申请）'}</strong>
                <small>账号：{payment.store_merchants?.username || payment.user_id}</small>
                <small>方式：{payment.payment_method === 'wechat' ? '微信支付' : '支付宝'} · 交易订单号：{payment.payment_reference}</small>
                <small>提交：{new Date(payment.created_at).toLocaleString()}</small>
                <div className="admin-review-actions">
                  <button className="btn btn--primary" disabled={busy} onClick={async () => { if (!window.confirm('请确认已收到 ¥'+(payment.amount_cents/100).toFixed(2)+'。审核通过将自动增加'+(payment.requested_hours ? payment.requested_hours+'小时' : (payment.requested_days||1)+'天')+'维护时间。')) return; setBusy(true); try { await callAdmin({action:'confirm_maintenance_payment',payment_id:payment.id}); await loadOrders(); setNotice('维护费审核通过，已累计'+(payment.requested_hours ? payment.requested_hours+'小时' : (payment.requested_days||1)+'天')+'服务器维护时间。') } catch(e) { setNotice(e.message) } finally { setBusy(false) } }}>核实到账并增加{payment.requested_hours ? payment.requested_hours+'小时' : (payment.requested_days||1)+'天'}</button>
                  <button className="btn btn--ghost admin-reject-button" disabled={busy} onClick={async () => { if (!window.confirm('确定拒绝该笔维护费申请？')) return; setBusy(true); try { await callAdmin({action:'reject_maintenance_payment',payment_id:payment.id,review_note:'未核实到账'}); await loadOrders(); setNotice('维护费申请已拒绝。') } catch(e) { setNotice(e.message) } finally { setBusy(false) } }}>拒绝申请</button>
                </div>
              </article>
            )) : <p className="muted">暂无待审核维护费申请。</p>}

            </section>
            <MaintenanceGiftPanel merchants={merchants} busy={busy} onGift={giftMerchantMaintenance} />
            <details className="admin-section-accordion" open>
              <summary><strong>开发商商品发布与上下架</strong><span>开发商自有商品独立管理 · 状态同步到开发商商城</span></summary>
              <div className="admin-section-accordion-body">
                <h3>发布开发商自有商品</h3>
                <p className="store-note">此处发布的商品归开发商独立所有，不写入商家自有商品表。发布后直接显示在开发商商城；下架仅影响开发商自有商品，不修改商家的自有商品或商家账号。</p>
                <div className="developer-file-form">
                  <label className="store-label">商品分类</label>
                  <input className="store-input" value={developerProductForm.game} maxLength={80} onChange={e => setDeveloperProductForm(v => ({...v,game:e.target.value}))} placeholder="例如：自研工具 / 软件服务" />
                  <label className="store-label">商品名称</label>
                  <input className="store-input" value={developerProductForm.product_name} maxLength={100} onChange={e => setDeveloperProductForm(v => ({...v,product_name:e.target.value}))} placeholder="填写商品名称" />
                  <label className="store-label">商品详情（选填）</label>
                  <textarea className="store-input" value={developerProductForm.description} maxLength={2000} onChange={e => setDeveloperProductForm(v => ({...v,description:e.target.value}))} placeholder="介绍商品功能、使用方式和注意事项" />
                  <label className="store-label">规格 / 授权时长</label>
                  <input className="store-input" value={developerProductForm.duration} maxLength={40} onChange={e => setDeveloperProductForm(v => ({...v,duration:e.target.value}))} placeholder="例如：永久 / 30天 / 24小时" />
                  <label className="store-label">售价（¥）</label>
                  <input className="store-input" type="number" min="0.01" step="0.01" value={developerProductForm.price} onChange={e => setDeveloperProductForm(v => ({...v,price:e.target.value}))} placeholder="例如：29.90" />
                  <button className="btn btn--primary" type="button" disabled={busy || !developerProductForm.game.trim() || !developerProductForm.product_name.trim() || !developerProductForm.price} onClick={createDeveloperProduct}>发布开发商自有商品</button>
                </div>
                <h3 style={{marginTop:'1.5rem'}}>开发商自有商品 · {developerProducts.length} 条</h3>
                {developerProducts.length ? developerProducts.map(item => <article className="developer-file-row" key={item.product_id}>
                  <div><strong>{item.game} · {item.product_name}</strong><small>编号：{item.product_id} · ¥{(item.price_cents/100).toFixed(2)} · {item.duration}</small><small>{item.active?'已上架':'已下架'} · {item.description || '暂无详情'}</small></div>
                  <div className="developer-file-actions"><button className="btn btn--ghost" type="button" disabled={busy} onClick={() => changeDeveloperProductPrice(item)}>修改价格</button><button className={item.active?'btn btn--ghost':'btn btn--primary'} type="button" disabled={busy} onClick={() => toggleDeveloperProduct(item)}>{item.active?'下架':'重新上架'}</button></div>
                </article>) : <p className="muted">暂无开发商自有商品。</p>}
              </div>
            </details>

            <section className="admin-section-accordion">
            <h3>激活项目管理中心</h3>
            <p className="store-note">为未来接入的游戏客户端或激活服务登记项目。项目密钥只在创建 / 轮换时显示一次；数据库仅保存 SHA-256 摘要。当前网关只验证 AeRifvX 授权，不会自动操作第三方游戏账号。</p>
            <div className="activation-project-form">
              <label className="store-label">项目代码（唯一标识，如 delta-client）</label>
              <input className="store-input" value={projectForm.project_code} onChange={event => setProjectForm(item => ({ ...item, project_code: event.target.value }))} placeholder="delta-client" />
              <label className="store-label">对应游戏 / 项目名称</label>
              <input className="store-input" value={projectForm.game} onChange={event => setProjectForm(item => ({ ...item, game: event.target.value }))} placeholder="三角洲行动" />
              <label className="store-label">适配器类型</label>
              <select className="store-input" value={projectForm.adapter_type} onChange={event => setProjectForm(item => ({ ...item, adapter_type: event.target.value }))}>
                <option value="license_only">仅授权验证（当前可用）</option>
                <option value="external_adapter">外部激活适配器（预留）</option>
              </select>
              <label className="store-label">公开配置 JSON</label>
              <textarea className="store-input activation-config-input" value={projectForm.public_config} onChange={event => setProjectForm(item => ({ ...item, public_config: event.target.value }))} spellCheck="false" />
              <button className="btn btn--primary" disabled={busy || !projectForm.project_code.trim() || !projectForm.game.trim()} onClick={createActivationProject}>创建激活项目并生成密钥</button>
            </div>
            {newProjectKey && <div className="activation-key-panel"><strong>请立即复制并保存项目访问密钥（仅显示一次）</strong><code>{newProjectKey}</code><button className="btn btn--ghost" onClick={() => { navigator.clipboard?.writeText(newProjectKey); setNotice('已请求复制项目密钥。') }}>复制密钥</button></div>}
            {activationProjects.length ? activationProjects.map(project => (
              <article className="activation-project-row" key={project.id}>
                <div><strong>{project.game} · {project.project_code}</strong><small>适配器：{project.adapter_type} · 创建：{new Date(project.created_at).toLocaleString()}</small><small>公开配置：{JSON.stringify(project.public_config || {})}</small></div>
                <span className={project.enabled ? 'activation-enabled' : 'activation-disabled'}>{project.enabled ? '已启用' : '未启用'}</span>
                <div className="activation-project-actions">
                  <button className="btn btn--ghost" disabled={busy} onClick={() => setProjectEnabled(project, !project.enabled)}>{project.enabled ? '停用项目' : '启用项目'}</button>
                  <button className="btn btn--ghost" disabled={busy} onClick={() => rotateProjectKey(project)}>轮换密钥</button>
                </div>
              </article>
            )) : <p className="muted">暂无激活项目。创建后将在此处管理。</p>}


            </section>
            <section className="admin-section-accordion">
            <h3>付款已核实 · 待交付订单</h3>
            <p className="store-note">此处单独显示已确认真实到账、但授权适配或授权模式仍未完成的订单。付款审核已完成不代表软件交付完成；未完成适配的商品不会开放下载或错误签发中央授权。</p>
            {deliveryPending.length ? deliveryPending.map(item => (
              <article key={item.id} className="developer-file-row">
                <div>
                  <strong>{item.selected_game} · {item.product_id}</strong>
                  <small>订单：{item.id} · 客户：{item.customer_email}</small>
                  <small>金额：¥{(item.amount_cents / 100).toFixed(2)} · 店铺：{item.merchant_store_name || 'AeRifvX'}</small>
                  <small>交付状态：{item.delivery_status === 'awaiting_integration' ? '等待中央授权适配/构建' : item.delivery_status === 'awaiting_review' ? '等待人工确认授权模式' : '交付异常'}</small>
                  <small>{item.delivery_note || '等待处理'}</small>
                </div>
              </article>
            )) : <p className="muted">暂无待交付订单。</p>}

            </section>
            <details className="admin-section-accordion">
            <summary><strong>已发放授权</strong><span>全部授权统一展开 · 默认收起，点击展开</span></summary>
            <div className="admin-section-accordion-body">
            <div className="admin-review-toolbar">
              <h3>已发放授权 · {licenses.length} 张</h3>
              <label className="admin-key-picker">
                <input type="checkbox" checked={!!validIds.length && selectedIds.length === validIds.length} disabled={busy || !validIds.length}
                  onChange={event => setSelection(event.target.checked ? validIds : [])} />
                全选有效卡密
              </label>
              <button className="btn btn--ghost admin-reject-button" type="button" disabled={busy || !(selection.length ? selectedIds : validIds).length} onClick={revokeGroup}>
                {selection.length ? '一键封禁卡密（' + selectedIds.length + '）' : '一键封禁全部有效卡密（' + validIds.length + '）'}
              </button>
            </div>
            <p className="store-note">卡密到期后，系统将自动永久删除对应订单、卡密及关联记录，包括已归档的订单。</p>
            {feedback.licenses && <p className="admin-action-feedback" role="status">{feedback.licenses}</p>}
            {licenses.length ? licenses.map(license => (
              <article className="admin-order-accordion" key={license.id}>
            <div className="admin-order-row-heading"><strong>{license.game} · {license.status === 'revoked' ? '已封禁' : new Date(license.expires_at).getTime() <= Date.now() ? '已过期' : new Date(license.starts_at).getTime() > Date.now() ? '尚未生效' : license.status === 'active' ? '正常使用' : license.status}</strong><span>{license.customer_email} · 到期 {new Date(license.expires_at).toLocaleDateString()} · 点击展开 / 收起</span></div>
                <div className="admin-order-expanded">
                  {validSet.has(license.id) && <label className="admin-key-picker">
                    <input type="checkbox" checked={selectedSet.has(license.id)} disabled={busy}
                      onChange={event => setSelection(old => old.includes(license.id) ? old.filter(id => id !== license.id) : [...old, license.id])} />
                    选择此卡密
                  </label>}
                  <small>客户：{license.customer_email}</small>
                  {revealedLicenseKeys[license.id]
                    ? <code style={{ overflowWrap: 'anywhere' }}>{revealedLicenseKeys[license.id]}</code>
                    : <button className="btn btn--ghost" disabled={busy} onClick={() => revealDeveloperLicenseKey(license)}>按需显示授权密钥</button>}
                  <small>到期：{new Date(license.expires_at).toLocaleString()}</small>
                  {license.revocation_reason && <small>封禁原因：{license.revocation_reason}</small>}
                  {license.status === 'active' && new Date(license.expires_at).getTime() > Date.now() && <button className="btn btn--ghost admin-reject-button" disabled={busy} onClick={() => revokeLicense(license)}>封禁卡密</button>}
                  {license.status === 'revoked' && <button className="btn btn--primary" disabled={busy} onClick={() => restoreDeveloperLicense(license)}>解除封禁</button>}
                </div>
              </article>
            )) : <p className="muted">暂无授权记录。</p>}
            </div>
          </details>
            </ReviewWorkspace>
            <section className="admin-section-accordion review-files">
            <h3 id="developer-project-downloads" style={{ scrollMarginTop: '90px' }}>开发商项目文件管理</h3>
            <p className="store-note">独立 Node.js 18+ 入口（.mjs、.cjs、可识别的 Node .js，无 import/export）和 Python 3 单文件入口（.py，无 __future__ 导入），最多 1 MB，可自动接入卡密 SDK，启动前设置环境变量 AERIFVX_LICENSE_KEY。其他格式仅私有保存，需适配后再发布。运行文件支持批量选择（最多20个），在订单审核通过后向买家开放；源码仅保存在私有存储，不向买家提供。源码上传后自动进行安全扫描与授权机制识别。</p>
            <div className="developer-file-form review-file-fields">
              <label className="store-label">关联商品
              <select className="store-input" value={fileProductId} onChange={event => { setFileProductId(event.target.value); if (event.target.value.startsWith("d_")) setDeveloperSourceFile(null); }}>
                {fileProducts.map(product => <option key={product.product_id} value={product.product_id}>{product.game} · {product.product_name}</option>)}
              </select>
              </label>
              <label className="store-label">运行文件（必填，可批量选择，单个最大200MB）
              <input className="store-input" type="file" multiple disabled={fileUploading || !fileProductId} onChange={event => setDeveloperRuntimeFiles(Array.from(event.target.files || []))}/>
              <small>支持一次选择多个运行文件，最多20个；单个最大200MB，本批次总量最大500MB。</small>{developerRuntimeFiles.length > 0 && <small>已选择 {developerRuntimeFiles.length} 个运行文件。</small>}
              </label>
              <label className="store-label">源码 ZIP（原有目录商品必填；开发商自有商品可不上传）
              <input className="store-input" type="file" accept=".zip,application/zip" disabled={fileUploading || !fileProductId || fileProductId.startsWith("d_")} onChange={event => setDeveloperSourceFile(event.target.files?.[0] || null)}/>
              </label>
              <label className="store-label">运行文件说明（选填）
              <input className="store-input" value={fileDescription} onChange={event => setFileDescription(event.target.value)} maxLength={300} placeholder="例如：Windows客户端安装包 / 正式版本"/>
              </label>
              <button className="btn btn--ghost" type="button" disabled={fileUploading || !fileProductId} onClick={uploadDeveloperFiles}>{fileUploading ? '上传与扫描中…' : '批量上传运行文件 + 源码 ZIP 并扫描'}</button>
            </div>
            <div className="review-catalog-grid">
            {developerSourceFiles.map(source => (
              <article className="developer-file-row" key={source.id}>
                <div><strong>源码扫描 · {source.product_id}</strong><small>{source.file_name} · {(source.file_size / 1024 / 1024).toFixed(2)} MB</small><small>扫描：{source.source_analysis_status} · 授权：{source.authorization_mode}</small><small>工程：{source.source_project_type || '待识别'} · 适配：{source.source_adapter_status || '未评估'} · 构建：{source.source_build_status || '未开始'}</small><small>{source.source_analysis_note || '等待扫描'}</small></div>
              </article>
            ))}
            {projectFiles.length ? projectFiles.map(file => (
              <article className="developer-file-row" key={file.id}>
                <div><strong>{file.file_name}</strong><small>{file.owner_type === 'developer' ? '开发商运行文件' : '商家文件'} · {file.store_merchants?.store_name || 'AeRifvX'} · 商品：{file.product_id}</small><small>{(file.file_size / 1024 / 1024).toFixed(2)} MB · {file.status === 'active' ? '可下载' : file.status === 'pending_sdk' ? '待适配 · 未开放下载' : '已删除'}</small><small>{file.description || '无文件说明'}</small></div>
                {file.status !== 'deleted' && <button className="btn btn--ghost admin-reject-button" disabled={busy} onClick={() => deleteProjectFile(file)}>删除文件并撤销下载</button>}
              </article>
            )) : <p className="muted">暂无项目运行文件。</p>}
            </div>
            </section>
            <section className="admin-section-accordion review-catalog">
                <h3>开发商原有目录商品上下架</h3>
                <p className="store-note">此处控制原有开发商授权目录。下架后开发商商城不再显示；依赖该目录的商家转售商品也会同步隐藏。商家自行发布的自有商品不受影响。</p>
                <div className="review-catalog-grid">
                {developerCatalog.map(item => <article className="developer-file-row" key={item.product_id}>
                  <div><strong>{item.game} · {item.product_name}</strong><small>{item.product_id} · ¥{(item.developer_price_cents/100).toFixed(2)} / {item.duration} · {item.active?'已上架':'已下架'}</small></div>
                  <div className="developer-file-actions"><button className="btn btn--ghost" type="button" disabled={busy} onClick={() => changeCatalogPrice(item)}>修改价格</button><button className={item.active?'btn btn--ghost':'btn btn--primary'} type="button" disabled={busy} onClick={() => toggleCatalogProduct(item)}>{item.active?'下架':'重新上架'}</button></div>
                </article>)}
                </div>
            </section>
          </div>
        )}

        {notice && <p className="store-message" role="status">{notice}</p>}
        <p className="store-note">请逐笔核对微信或支付宝账单。过期订单永久删除后，系统无法再用该订单的支付单号查重。</p>
      </div>
    </section>
  )
}
