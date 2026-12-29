import React, { useCallback, useEffect, useRef, useState } from 'react'

const CHECK_INTERVAL = 15000
const RETRY_INTERVAL = 12000
const MAX_RETRIES = 8
const CHECK_TIMEOUT = 4500

async function checkInternet() {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), CHECK_TIMEOUT)
  try {
    // HEAD bypasses the service worker's GET-only cache and tests the actual site origin.
    const healthUrl = new URL('./', document.baseURI)
    healthUrl.searchParams.set('_ax_health', String(Date.now()))
    const response = await fetch(healthUrl.href, { method: 'HEAD', cache: 'no-store', credentials: 'omit', redirect: 'follow', signal: controller.signal })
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
  const running = useRef(false)
  const offlineRef = useRef(false)
  const attemptsRef = useRef(0)
  const timer = useRef(null)
  const heartbeat = useRef(null)
  const toastTimer = useRef(null)
  const retryRef = useRef(null)

  const stopTimers = useCallback(() => { window.clearTimeout(timer.current); window.clearInterval(heartbeat.current) }, [])
  const markOffline = useCallback(() => {
    if (offlineRef.current) return
    offlineRef.current = true
    setRestored(false); setOffline(true); setAttempts(0); attemptsRef.current = 0; setExhausted(false)
    stopTimers()
    timer.current = window.setTimeout(() => retryRef.current && retryRef.current(), RETRY_INTERVAL)
  }, [stopTimers])

  const check = useCallback(async (automatic) => {
    if (running.current || (automatic && !offlineRef.current)) return
    running.current = true; setChecking(true)
    if (automatic) {
      const next = Math.min(MAX_RETRIES, attemptsRef.current + 1)
      attemptsRef.current = next; setAttempts(next); if (next >= MAX_RETRIES) setExhausted(true)
    }
    const success = await checkInternet()
    running.current = false; setChecking(false)
    if (success) {
      const wasOffline = offlineRef.current
      offlineRef.current = false; stopTimers(); setOffline(false); setExhausted(false); setAttempts(0); attemptsRef.current = 0
      if (wasOffline) { setRestored(true); window.clearTimeout(toastTimer.current); toastTimer.current = window.setTimeout(() => setRestored(false), 3000) }
      heartbeat.current = window.setInterval(async () => { if (!running.current && !(await checkInternet())) markOffline() }, CHECK_INTERVAL)
      return
    }
    markOffline()
    if (automatic && attemptsRef.current >= MAX_RETRIES) { setExhausted(true); window.clearTimeout(timer.current) }
    else if (offlineRef.current) timer.current = window.setTimeout(() => retryRef.current && retryRef.current(), RETRY_INTERVAL)
  }, [markOffline, stopTimers])

  retryRef.current = () => { if (attemptsRef.current >= MAX_RETRIES) { setExhausted(true); return }; check(true) }

  useEffect(() => {
    const onOffline = () => markOffline()
    const onOnline = () => check(offlineRef.current)
    window.addEventListener('offline', onOffline); window.addEventListener('online', onOnline)
    if (navigator.onLine === false) markOffline(); else check(false)
    return () => { stopTimers(); window.clearTimeout(toastTimer.current); window.removeEventListener('offline', onOffline); window.removeEventListener('online', onOnline) }
  }, [check, markOffline, stopTimers])

  const manualRetry = () => {
    if (running.current) return
    attemptsRef.current = 0; setAttempts(0); setExhausted(false); stopTimers()
    check(false).then(() => { if (offlineRef.current) timer.current = window.setTimeout(() => retryRef.current && retryRef.current(), RETRY_INTERVAL) })
  }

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