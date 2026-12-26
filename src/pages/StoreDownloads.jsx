import React, { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import useSEO from '../hooks/useSEO'
import PageHead from '../components/PageHead'
import '../styles/store.css'
import StoreThemeToggle from '../components/StoreThemeToggle'
import ShopAccessGate from '../components/ShopAccessGate'
import { buyerAuthenticatedFetch } from '../services/buyerSession'

const SUPABASE_URL = 'https://pgcveuohlpvygipzbqio.supabase.co'
const SUPABASE_KEY = 'sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
const ORDER_STORAGE_KEY = 'aerifvx_guest_store_order'

export default function StoreDownloads() {
  const { slug } = useParams()
  const merchantOrderKey = slug ? 'aerifvx_merchant_order_' + slug : ORDER_STORAGE_KEY
  useSEO({ title: '项目文件下载中心', description: 'AeRifvX 商城已购项目文件详情与安全下载中心。' })
  const [order, setOrder] = useState(() => {
    try { return JSON.parse(localStorage.getItem(merchantOrderKey) || 'null') } catch { return null }
  })
  const [files, setFiles] = useState([])
  const [orders, setOrders] = useState([])
  const [selectedOrderId, setSelectedOrderId] = useState(() => { try { return JSON.parse(localStorage.getItem(merchantOrderKey) || 'null')?.id || '' } catch { return '' } })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [updatedAt, setUpdatedAt] = useState('')

  const refresh = useCallback(async () => {
    const saved = (() => { try { return JSON.parse(localStorage.getItem(merchantOrderKey) || 'null') } catch { return null } })()
    setLoading(true)
    setError('')
    try {
      // Signed-in buyers can recover all account-linked orders, not just the latest localStorage order.
      const historyResult = await buyerAuthenticatedFetch(SUPABASE_URL + '/functions/v1/create-store-order', {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'list_my_orders' })
      })
      if (historyResult.response?.ok) {
        const historyData = await historyResult.response.json().catch(() => ({}))
        const accountOrders = (historyData.orders || []).filter(item => slug
          ? item.merchant_store_slug === slug
          : !item.merchant_store_slug)
        const mergedOrders = [...accountOrders]
        if (saved?.id && (!slug || saved.merchant_store_slug === slug) && !mergedOrders.some(item => item.id === saved.id)) {
          mergedOrders.push(saved)
        } else if (saved?.id) {
          const existing = mergedOrders.find(item => item.id === saved.id)
          if (existing && saved.guest_token) existing.guest_token = saved.guest_token
        }
        mergedOrders.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
        setOrders(mergedOrders)
        if (mergedOrders.length) {
          const selected = mergedOrders.find(item => item.id === selectedOrderId) || mergedOrders[0]
          if (selected.id !== selectedOrderId) setSelectedOrderId(selected.id)
          let detailData
          if (historyResult.session?.access_token) {
            const detailResult = await buyerAuthenticatedFetch(SUPABASE_URL + '/functions/v1/create-store-order', {
              method: 'POST',
              headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'lookup_my_order', order_id: selected.id })
            })
            if (detailResult.response?.ok) detailData = await detailResult.response.json().catch(() => ({}))
          }
          // Older guest orders remain accessible with their original device-held token.
          if (!detailData && selected.guest_token) {
            const isMerchantOrder = !!selected.merchant_store_slug
            const response = await fetch(SUPABASE_URL + '/functions/v1/' + (isMerchantOrder ? 'merchant-storefront' : 'create-store-order'), {
              method: 'POST',
              headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'lookup', order_id: selected.id, guest_token: selected.guest_token, ...(isMerchantOrder ? { slug: selected.merchant_store_slug } : {}) })
            })
            detailData = await response.json().catch(() => ({}))
            if (!response.ok) throw new Error(detailData.error || '订单文件查询失败，请稍后重试。')
          }
          if (!detailData?.order) throw new Error('订单详情暂时无法读取，请刷新后重试。')
          const next = { ...selected, ...detailData.order, license: detailData.license || null, files: detailData.files || [] }
          setOrder(next)
          setFiles(detailData.files || [])
          setUpdatedAt(new Date().toLocaleTimeString())
          return
        }
      }

      // Fallback for older guest orders that are not linked to a buyer account.
      if (!saved?.id || !saved?.guest_token || (slug && saved.merchant_store_slug !== slug) || (!slug && saved.merchant_store_slug)) {
        setOrders([])
        setOrder(null)
        setFiles([])
        setError('当前账号暂无此店铺订单；旧版访客订单请使用创建订单时的设备和浏览器查询。')
        return
      }
      setOrders([saved])
      if (selectedOrderId !== saved.id) setSelectedOrderId(saved.id)
      const isMerchantOrder = !!saved.merchant_store_slug
      const response = await fetch(SUPABASE_URL + '/functions/v1/' + (isMerchantOrder ? 'merchant-storefront' : 'create-store-order'), {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lookup', order_id: saved.id, guest_token: saved.guest_token, ...(isMerchantOrder ? { slug: saved.merchant_store_slug } : {}) })
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || '订单文件查询失败，请稍后重试。')
      const next = { ...saved, ...data.order, license: data.license || null, files: data.files || [] }
      localStorage.setItem(merchantOrderKey, JSON.stringify(next))
      if (next.merchant_store_slug) localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(next))
      setOrder(next)
      setFiles(data.files || [])
      setUpdatedAt(new Date().toLocaleTimeString())
    } catch (e) {
      setError(e.message || '暂时无法连接下载服务。')
      setFiles([])
    } finally {
      setLoading(false)
    }
  }, [merchantOrderKey, selectedOrderId, slug])

  useEffect(() => { refresh() }, [refresh])

  const approved = order?.payment_status === 'paid' && order?.payment_review_status === 'approved'
  const merchantDeliveryReady = order?.merchant_store_slug
    ? ['delivered', 'merchant_managed'].includes(order?.delivery_status)
    : order?.delivery_status === 'delivered'
  const licenseStartsAt = order?.license?.starts_at ? Date.parse(order.license.starts_at) : Number.NaN
  const licenseStarted = Number.isFinite(licenseStartsAt) && licenseStartsAt <= Date.now()
  const licenseNotStarted = approved && merchantDeliveryReady && (order?.license?.status === 'not_started' || (Number.isFinite(licenseStartsAt) && licenseStartsAt > Date.now()))
  const licenseRevoked = approved && merchantDeliveryReady && order?.license?.status === 'revoked'
  const licenseExpired = approved && merchantDeliveryReady && (order?.license?.status === 'expired' || (order?.license?.status === 'active' && Number.isFinite(Date.parse(order?.license?.expires_at)) && Date.parse(order.license.expires_at) <= Date.now()))
  const licenseAccessAllowed = !order?.license || (order.license.status === 'active' && licenseStarted && Number.isFinite(Date.parse(order.license.expires_at)) && Date.parse(order.license.expires_at) > Date.now())
  const canDownload = approved && merchantDeliveryReady && licenseAccessAllowed
  const licenseActive = canDownload && order?.license?.status === 'active' && licenseStarted && typeof order?.license?.license_key === 'string' && order.license.license_key.length > 0
  const licenseUnavailable = approved && merchantDeliveryReady && !!order?.license && !licenseAccessAllowed && !licenseRevoked && !licenseExpired && !licenseNotStarted
  const status = !order ? '尚无订单' : order.payment_status === 'cancelled' ? '订单已取消' : order.payment_review_status === 'pending' ? '付款审核中' : order.payment_review_status === 'rejected' ? '付款审核未通过' : licenseRevoked ? '授权已撤销' : licenseExpired ? '授权已过期' : licenseNotStarted ? '授权尚未生效' : licenseUnavailable ? '授权暂不可用' : approved && !merchantDeliveryReady ? '交付处理中' : canDownload ? '已开放下载' : '等待付款确认'

  async function copyLicenseKey() {
    if (!licenseActive) return
    try {
      await navigator.clipboard.writeText(order.license.license_key)
      setNotice('授权密钥已复制。')
    } catch {
      setNotice('自动复制失败，请长按上方密钥文本手动复制。')
    }
  }

  return <main className="store-v2 store-ambient-page arx-review-ambient store-download-shell"><ShopAccessGate /><div className="store-v2-topbar"><a className="store-v2-brand" href={slug ? "#/merchant/"+slug : "#/game-store"}><span className="store-v2-mark">A</span><span><b>AeRifvX</b><small>SECURE DOWNLOAD CENTER</small></span></a><StoreThemeToggle /></div><section className="section store-download-page">
    <div className="container">
      <PageHead eyebrow="AERIFVX / DOWNLOAD CENTER" title="项目文件下载中心" lede="集中查看多笔已购订单、授权密钥与项目文件。下载权限以服务器实时审核及交付状态为准。" crumbs={slug ? [{ label: '商家店铺', to: '/merchant/' + slug }, { label: '买家下载中心' }] : [{ label: 'GAME STORE', to: '/game-store' }, { label: 'DOWNLOAD CENTER' }]} />
      <div className="store-download-toolbar">
        <div><span className="index-no">SECURE FILE ACCESS</span><h2 className="display-s">我的项目文件</h2><p className="muted">优先显示当前登录账号的订单历史；旧版访客订单仍可使用原设备保存的订单凭证查询。</p></div>
        <button className="btn btn--primary" type="button" onClick={refresh} disabled={loading}>{loading ? '正在同步…' : '刷新文件列表 ↻'}</button>
      </div>
      {orders.length > 1 && <div className="store-download-history">
        <label htmlFor="store-download-order-select">订单记录（共 {orders.length} 笔）</label>
        <select id="store-download-order-select" value={selectedOrderId || order?.id || ''} onChange={event => setSelectedOrderId(event.target.value)}>
          {orders.map(item => <option key={item.id} value={item.id}>{item.selected_game || 'AeRifvX 项目'} · ¥{((item.amount_cents || 0) / 100).toFixed(2)} · {item.payment_status === 'cancelled' ? '已取消' : item.payment_review_status === 'pending' ? '审核中' : item.payment_review_status === 'rejected' ? '审核未通过' : item.payment_status === 'paid' ? '已付款' : '待付款'} · {String(item.id).slice(0, 8)}</option>)}
        </select>
      </div>}

      {!order?.id ? <div className="store-download-empty"><span className="index-no">NO ORDER CREDENTIAL</span><h3>暂时没有可显示的订单</h3><p>{error || '请先在商城创建订单。订单凭证会安全保存在当前设备。'}</p><a className="btn btn--primary" href={slug ? "#/merchant/" + slug : "#/game-store"}>{slug ? "返回商家店铺" : "返回游戏工具商城"}</a></div> : <>
        <article className="store-download-order">
          <div className="store-download-order-top"><div><span className="index-no">ORDER / {String(order.id).slice(0, 8).toUpperCase()}</span><h3>{order.selected_game || 'AeRifvX 项目'} · 文件权限</h3></div><span className={canDownload ? 'store-download-status is-approved' : 'store-download-status'}>{status}</span></div>
          <div className="store-download-meta"><div><small>订单编号</small><code>{order.id}</code></div><div><small>商品金额</small><strong>¥{((order.amount_cents || 0) / 100).toFixed(2)}</strong></div><div><small>联系邮箱</small><strong>{order.customer_email || order.email || '—'}</strong></div><div><small>付款审核</small><strong>{order.payment_review_status === 'approved' ? '已通过' : order.payment_review_status === 'pending' ? '审核中' : order.payment_review_status === 'rejected' ? '已拒绝' : '待提交'}</strong></div></div>
          {!canDownload && <p className="store-download-lock">{licenseRevoked ? '授权已撤销，文件下载权限已关闭。' : licenseExpired ? '授权已过期，文件下载权限已关闭。' : licenseNotStarted ? '授权尚未生效，生效前不会展示密钥或开放文件下载。' : licenseUnavailable ? '授权状态暂不可用，系统已暂停新下载链接的签发。请联系平台支持。' : order.payment_status === 'cancelled' ? '该订单已取消，不能下载文件。' : order.payment_review_status === 'pending' ? '管理员正在审核付款凭证。审核通过且交付完成后，本页面会开放对应项目文件下载。' : order.payment_review_status === 'rejected' ? '该订单未通过审核，暂不开放文件下载。请返回店铺查看订单处理结果。' : approved && !merchantDeliveryReady ? (order.delivery_status === 'awaiting_integration' ? '付款已核实，中央授权适配仍在处理中，暂不开放下载。' : '付款已核实，商品授权模式仍待确认，暂不开放下载。') : '完成付款并提交支付订单号，且管理员审核通过后，文件下载权限才会开放。'}</p>}
        </article>

        {licenseActive && <article className="store-download-license">
          <div className="store-download-license-head"><div><span className="index-no">AERIFVX / LICENSE DELIVERY</span><h3>授权密钥已发放</h3><p>该密钥仅对应当前已审核通过的订单，请妥善保管。</p></div><span className="store-download-status is-approved">正常使用</span></div>
          <code className="store-download-license-key">{order.license.license_key}</code>
          <div className="store-download-license-actions"><small>有效期至：{order.license.expires_at ? new Date(order.license.expires_at).toLocaleString() : '以授权服务返回为准'}</small><button className="btn btn--primary" type="button" onClick={copyLicenseKey}>复制授权密钥</button></div>
        </article>}
        {licenseRevoked && <article className="store-download-license is-revoked"><span className="index-no">AERIFVX / LICENSE STATUS</span><h3>授权已撤销</h3><p>该订单对应的授权已被管理员撤销，密钥不再展示，也不能继续使用。</p></article>}
        {licenseExpired && <article className="store-download-license is-revoked"><span className="index-no">AERIFVX / LICENSE STATUS</span><h3>授权已过期</h3><p>该授权已超过有效期，密钥不再展示。</p></article>}
        {licenseNotStarted && <article className="store-download-license"><span className="index-no">AERIFVX / LICENSE STATUS</span><h3>授权尚未生效</h3><p>该授权将于 {order.license?.starts_at ? new Date(order.license.starts_at).toLocaleString() : '开始时间确认后'} 生效；生效前不会展示密钥或开放文件下载。</p></article>}
        {canDownload && order?.license?.status === 'active' && !licenseActive && <p className="store-download-lock">授权状态已确认，但密钥暂时无法读取。请刷新页面；若仍无法显示，请联系平台支持。</p>}

        <div className="store-download-list-head"><div><span className="index-no">AVAILABLE ASSETS</span><h3>可下载文件 <small>({canDownload ? files.length : 0})</small></h3></div>{updatedAt && <small>最近同步：{updatedAt}</small>}</div>
        {canDownload && files.length > 0 ? <div className="store-download-grid">{files.map(file => <article className="store-download-file" key={file.id}><div className="store-download-file-icon">↓</div><div className="store-download-file-copy"><strong>{file.file_name}</strong><p>{(file.file_size / 1024 / 1024).toFixed(2)} MB · {file.mime_type || '项目文件'}</p><small>{file.description || 'AeRifvX 项目资源文件'} · 下载链接有效期约10分钟</small></div><a className="btn btn--primary" href={file.download_url} target="_blank" rel="noreferrer" download>下载文件 ↗</a></article>)}</div> : <div className="store-download-empty compact"><h3>{canDownload ? (licenseActive ? '授权已发放，暂无额外文件' : '该商品暂未配置可下载文件') : '文件暂未开放'}</h3><p>{canDownload ? (licenseActive ? '授权密钥已在上方显示；此商品当前未配置额外运行文件。' : '付款审核已通过，但开发商或商家尚未为此商品上传文件。') : '当前订单尚未获得文件下载权限。'}</p></div>}
      </>}
      {notice && <p className="store-download-notice" role="status">{notice}</p>}
      {error && order?.id && <p className="store-download-error">{error}</p>}
      <div className="store-download-footer"><a href={slug ? "#/merchant/" + slug : "#/game-store"}>← 返回{slug ? "商家店铺" : "商城"}</a><span>下载链接由服务器签发；已被开发商删除的文件不会出现在列表中。</span></div>
    </div>
  </section></main>
}
