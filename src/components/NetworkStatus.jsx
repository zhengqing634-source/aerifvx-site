import React, { useEffect, useRef, useState } from 'react'

const CHECK_INTERVAL = 15000
const RETRY_INTERVAL = 12000
const MAX_RETRIES = 8
const CHECK_TIMEOUT = 4500

async function checkInternet(controller) {
  const timeout = window.setTimeout(() => controller.abort(), CHECK_TIMEOUT)
  try {
    // HEAD bypasses the service worker's GET-only cache and tests the actual site origin.
    const healthUrl = new URL('./', document.baseURI)
    healthUrl.searchParams.set('_ax_health', String(Date.now()))
    const response = await fetch(healthUrl.href, { method: 'HEAD', cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal })
    return response.ok && !response.headers.has('cf-mitigated')
  } catch { return false }
  finally { window.clearTimeout(timeout) }
}

export default function NetworkStatus() {
  const [offline, setOffline] = useState(false)
  const [restored, setRestored] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [checking, setChecking] = useState(false)
  const [exhausted, setExhausted] = useState(false)
  const retryRef = useRef(null)

  useEffect(() => {
    // One timer and one request per mounted monitor, including manual retries.
    let timer, toastTimer, active
    let disconnected = false
    let retries = 0

    function schedule() {
      window.clearTimeout(timer)
      if (document.hidden) return
      if (!disconnected) timer = window.setTimeout(() => check(false), CHECK_INTERVAL)
      else if (retries < MAX_RETRIES) timer = window.setTimeout(() => check(true), RETRY_INTERVAL)
    }

    function markOffline() {
      disconnected = true
      setOffline(true)
      setRestored(false)
      setExhausted(retries >= MAX_RETRIES)
      schedule()
    }

    async function check(automatic) {
      if (active) return
      window.clearTimeout(timer)
      const request = new AbortController()
      active = request
      if (automatic) setAttempts(++retries)
      setChecking(true)
      const success = await checkInternet(request)
      // An offline event or unmount invalidates even a late successful response.
      if (active !== request) return
      active = null
      setChecking(false)
      if (!success) return markOffline()
      if (disconnected) {
        disconnected = false
        retries = 0
        setAttempts(0)
        setExhausted(false)
        setOffline(false)
        setRestored(true)
        window.clearTimeout(toastTimer)
        toastTimer = window.setTimeout(() => setRestored(false), 3000)
      }
      schedule()
    }

    function cancel() {
      window.clearTimeout(timer)
      active?.abort()
      active = null
    }
    function onOffline() {
      cancel()
      setChecking(false)
      markOffline()
    }
    function onOnline() {
      if (!document.hidden) check(false)
    }
    function onVisibility() {
      if (document.hidden) window.clearTimeout(timer)
      else if (!navigator.onLine) onOffline()
      else onOnline()
    }
    retryRef.current = () => {
      if (active) return
      retries = 0
      setAttempts(0)
      setExhausted(false)
      check(false)
    }

    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisibility)
    onVisibility()
    return () => {
      cancel()
      retryRef.current = null
      window.clearTimeout(toastTimer)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  const manualRetry = () => retryRef.current?.()

  return (
    <>
      <div className={'offline-overlay' + (offline ? ' show' : '')} aria-hidden={!offline}>
        <div className="offline-card">
          <svg className="offline-anim" viewBox="0 0 120 90" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
              <path className="oa-wave w1" d="M42 52a24 24 0 0 1 34 0" />
              <path className="oa-wave w2" d="M32 38a40 40 0 0 1 54 0" />
              <path className="oa-wave w3" d="M22 24a56 56 0 0 1 74 0" />
            </g><circle className="oa-dot" cx="59" cy="66" r="5" fill="currentColor" />
          </svg>
          <h3 className="display-s">正在恢复网络连接</h3>
          <p className="muted">设备网络或 AeRifvX 服务暂时无法访问，正在检测真实网络连通性。</p>
          <div className="offline-dots" aria-label="六点连接加载动画"><i/><i/><i/><i/><i/><i/></div>
          <p className="offline-retry-count" role="status" aria-live="polite">
            {exhausted ? '自动重连已完成' : checking ? '正在检测连接…' : '自动重连 ' + attempts + ' / ' + MAX_RETRIES + ' 次 · 每 12 秒一次'}
          </p>
          <button type="button" className="btn btn--primary" disabled={checking} onClick={manualRetry}>{checking ? '检测中…' : exhausted ? '再次手动连接' : '立即重新连接'}</button>
          <p className="muted">恢复网络后将自动返回当前页面，不会清除当前登录状态。</p>
        </div>
      </div>
      <div className={'net-restore-toast' + (restored ? ' show' : '')} role="status" aria-live="polite">✓ 网络已恢复，继续浏览</div>
    </>
  )
}