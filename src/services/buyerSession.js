import { fetchWithTimeout } from './network'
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
  try {
    const current = readBuyerSession()
    const accountId = current?.account?.id || current?.account?.user_id || current?.user?.id
    if (accountId) localStorage.removeItem('aerifvx_store_consent_v1:' + accountId)
    sessionStorage.removeItem('aerifvx_store_consent_guest_v1')
  } catch {}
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

// A rotated token can belong to a different account after a sign-in in another tab.
function sameBuyer(previous, latest) {
  const id = value => value?.user?.id || value?.account?.user_id || value?.account?.id
  if (!id(previous) || id(previous) !== id(latest)) {
    const error = new Error('登录账号已变更，请确认当前账号后重新操作。')
    error.code = 'BUYER_ACCOUNT_CHANGED'
    throw error
  }
  return latest
}

async function refreshBuyerSession(session) {
  if (!session?.refresh_token) return session || null
  if (refreshPromise && refreshingToken === session.refresh_token) return refreshPromise
  refreshingToken = session.refresh_token
  const tokenBeingRefreshed = session.refresh_token
  refreshPromise = (async () => {
    const response = await fetchWithTimeout(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || !data.access_token) {
      let current = readBuyerSession()
      const invalidGrant = response.status === 400 || response.status === 401
      // 同一浏览器的其他标签页可能已轮换 refresh token；优先复用新会话。
      if (invalidGrant && current?.access_token && current.refresh_token === session.refresh_token) {
        current = await waitForRotatedSession(session.refresh_token) || current
      }
      if (invalidGrant && current?.access_token && current.refresh_token && current.refresh_token !== session.refresh_token) return sameBuyer(session, current)
      // 不因一次续期失败清除本地会话。网络波动、后台休眠或并发轮换都不应触发自动退出。
      const message = data.msg || data.message || data.error_description || (invalidGrant
        ? '登录状态已保留，但服务器暂未接受会话续期。请检查网络后重试；系统不会自动退出账号。'
        : '账号会话续期暂时失败，请检查网络后重试。')
      const error = new Error(message)
      error.code = invalidGrant ? 'BUYER_SESSION_REFRESH_REJECTED' : 'BUYER_SESSION_REFRESH_TEMPORARY'
      throw error
    }
    const current = readBuyerSession()
    // 用户若在续期请求途中主动退出，不能让迟到的续期响应重新写回登录状态。
    if (!current?.access_token || !current.refresh_token) return null
    // 若另一标签页已先写入更新后的令牌，保留那份更新后的会话。
    if (current.refresh_token !== tokenBeingRefreshed) return sameBuyer(session, current)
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
  if (expiresAt && expiresAt <= Math.floor(Date.now() / 1000) + 300 && session.refresh_token) {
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
  if (response.status === 401 && session.refresh_token) {
    try {
      const refreshed = await refreshBuyerSession(session)
      if (refreshed?.access_token && refreshed.refresh_token !== session.refresh_token) {
        session = refreshed
        response = await send(session)
      }
    } catch (error) {
      // Keep the saved account session. Callers receive the original response/error;
      // they must not redirect to login merely because a refresh attempt failed.
      return { response, session, refreshError: error }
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
