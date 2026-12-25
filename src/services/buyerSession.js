const SUPABASE_URL = 'https://pgcveuohlpvygipzbqio.supabase.co'
const SUPABASE_KEY = 'sb_publishable_saAV5gm4NdXA8dc9NhuItQ_iAEV6yXG'
export const BUYER_SESSION_KEY = 'aerifvx_buyer_session'
export const BUYER_SESSION_EVENT = 'aerifvx-buyer-session'

let refreshPromise = null
let refreshingToken = null

function emitSessionChange() {
  try { window.dispatchEvent(new Event(BUYER_SESSION_EVENT)) } catch {
    try { const event = document.createEvent('Event'); event.initEvent(BUYER_SESSION_EVENT, false, false); window.dispatchEvent(event) } catch {}
  }
}

export function readBuyerSession() {
  try {
    const value = JSON.parse(localStorage.getItem(BUYER_SESSION_KEY) || 'null')
    return value && typeof value.access_token === 'string' && value.access_token ? value : null
  } catch { return null }
}

export function saveBuyerSession(session) {
  if (!session?.access_token) throw new Error('登录服务未返回有效凭证')
  const expiresIn = Number(session.expires_in || 0)
  const next = {
    ...session,
    expires_at: Number(session.expires_at || (expiresIn ? Math.floor(Date.now() / 1000) + expiresIn : 0))
  }
  localStorage.setItem(BUYER_SESSION_KEY, JSON.stringify(next))
  emitSessionChange()
  return next
}

export function clearBuyerSession() {
  localStorage.removeItem(BUYER_SESSION_KEY)
  emitSessionChange()
}

async function waitForRotatedSession(previousRefreshToken) {
  const deadline = Date.now() + 1400
  while (Date.now() < deadline) {
    const latest = readBuyerSession()
    if (!latest?.access_token) return null
    if (latest.refresh_token && latest.refresh_token !== previousRefreshToken) return latest
    await new Promise(resolve => window.setTimeout(resolve, 100))
  }
  return null
}

async function refreshBuyerSession(session) {
  if (!session?.refresh_token) return null
  if (refreshPromise && refreshingToken === session.refresh_token) return refreshPromise
  refreshingToken = session.refresh_token
  const tokenBeingRefreshed = session.refresh_token
  refreshPromise = (async () => {
    const response = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || !data.access_token) {
      let current = readBuyerSession()
      const invalidGrant = response.status === 400 || response.status === 401
      // 另一标签页可能正在轮换同一 refresh token；等待它把新会话写入共享存储。
      if (invalidGrant && current?.access_token && current.refresh_token === session.refresh_token) {
        current = await waitForRotatedSession(session.refresh_token) || current
      }
      if (invalidGrant && current?.access_token && current.refresh_token && current.refresh_token !== session.refresh_token) return current
      if (invalidGrant && current?.refresh_token === session.refresh_token) clearBuyerSession()
      if (invalidGrant) return null
      throw new Error(data.msg || data.message || data.error_description || '账号会话续期暂时失败，请检查网络后重试。')
    }
    const current = readBuyerSession()
    // 用户若在续期请求途中主动退出，不能让迟到的续期响应重新写回登录状态。
    if (!current?.access_token || !current.refresh_token) return null
    // 若另一标签页已先写入更新后的令牌，保留那份更新后的会话。
    if (current.refresh_token !== tokenBeingRefreshed) return current
    const next = saveBuyerSession({
      ...current,
      ...data,
      account: current?.account || session.account,
      expires_at: data.expires_at || Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600)
    })
    return next
  })()
  const activePromise = refreshPromise
  try { return await activePromise } finally {
    if (refreshingToken === tokenBeingRefreshed && refreshPromise === activePromise) { refreshPromise = null; refreshingToken = null }
  }
}

export async function getBuyerSession() {
  const session = readBuyerSession()
  if (!session) return null
  const expiresAt = Number(session.expires_at || 0)
  if (expiresAt && expiresAt <= Math.floor(Date.now() / 1000) + 90 && session.refresh_token) {
    return await refreshBuyerSession(session)
  }
  return session
}

export async function buyerAuthenticatedFetch(input, init = {}) {
  let session = await getBuyerSession()
  if (!session?.access_token) return { response: null, session: null }
  const send = active => fetch(input, {
    ...init,
    headers: { ...(init.headers || {}), Authorization: 'Bearer ' + active.access_token }
  })
  let response = await send(session)
  if (response.status === 401) {
    if (!session.refresh_token) {
      clearBuyerSession()
      return { response: null, session: null }
    }
    const refreshed = await refreshBuyerSession(session)
    if (!refreshed?.access_token) return { response: null, session: null }
    session = refreshed
    response = await send(session)
    if (response.status === 401) {
      clearBuyerSession()
      return { response: null, session: null }
    }
  }
  return { response, session }
}

export function createBrowserDeviceId() {
  try {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID()
    const bytes = new Uint8Array(16)
    window.crypto.getRandomValues(bytes)
    return Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('')
  } catch {
    return 'arx-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14)
  }
}
