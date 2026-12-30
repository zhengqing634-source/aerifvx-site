import { connectivity } from './reachability'

// Bounded network requests for user-facing page loads.
// A slow or unreachable API must fail visibly instead of leaving a page spinning forever.
async function request(input, init, timeoutMs, readJson) {
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(input, { ...init, signal: controller.signal })
    if (!readJson) return response
    const data = await response.json()
    if (response.ok && data && !response.headers.has('cf-mitigated')) {
      connectivity.dispatchEvent(new Event('service-ok'))
    }
    return { response, data }
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new Error(`网络请求超时（${Math.round(timeoutMs / 1000)}秒），请检查网络后重试。`)
    }
    if (readJson && error instanceof SyntaxError) throw new Error('服务响应异常，请稍后重试。')
    if (readJson && error instanceof TypeError) throw new Error('无法连接商城服务，请检查网络后重试。')
    throw error
  } finally {
    window.clearTimeout(timer)
  }
}

export function fetchWithTimeout(input, init = {}, timeoutMs = 8000) {
  return request(input, init, timeoutMs, false)
}

// Cover the body as well as the headers. Never replay a single-use login token.
export function fetchJsonWithTimeout(input, init = {}, timeoutMs = 15000) {
  return request(input, init, timeoutMs, true)
}
