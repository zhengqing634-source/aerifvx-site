import React, { useEffect, useRef, useState } from 'react'
import ConnectionNotice from './ConnectionNotice'
import { connectivity, probeSite, publishStatus } from '../services/reachability'

const CHECK_INTERVAL = 45000
const RETRY_INTERVAL = 12000
const MAX_RETRIES = 8

export default function NetworkStatus() {
  const [status, setStatus] = useState('ok')
  const [restored, setRestored] = useState(false)
  const [attempts, setAttempts] = useState(0)
  const [checking, setChecking] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const retryRef = useRef(null)
  const exhausted = attempts >= MAX_RETRIES && !checking
  const offline = status === 'lost' && !dismissed

  useEffect(() => {
    let timer, toastTimer, active, offlineSignal = false
    let state = 'ok'
    let retries = 0
    let lastSuccess = performance.now()

    function cancel() {
      clearTimeout(timer)
      active?.abort()
      active = null
    }

    function schedule() {
      clearTimeout(timer)
      if (document.hidden) return
      if (state === 'ok') {
        timer = setTimeout(() => check(false), Math.max(0, CHECK_INTERVAL - (performance.now() - lastSuccess)))
      } else if (retries < MAX_RETRIES) {
        timer = setTimeout(() => check(true), RETRY_INTERVAL)
      }
    }

    function reachable() {
      cancel()
      offlineSignal = false
      lastSuccess = performance.now()
      if (state === 'lost') {
        setRestored(true)
        clearTimeout(toastTimer)
        toastTimer = setTimeout(() => setRestored(false), 3000)
      }
      state = 'ok'
      retries = 0
      setChecking(false)
      setAttempts(0)
      setDismissed(false)
      setStatus(state)
      publishStatus(state)
      schedule()
    }

    async function check(automatic, firstResult) {
      if (document.hidden || active) return
      clearTimeout(timer)
      const request = new AbortController()
      active = request
      if (automatic) setAttempts(++retries)
      setChecking(true)
      const result = await probeSite(!!firstResult, request)
      if (active !== request) return
      if (result === 'ok') return reachable()
      if (!firstResult) {
        // Keep the round active so duplicate events cannot start more probes.
        timer = setTimeout(() => {
          active = null
          check(false, result)
        }, 1200)
        return
      }
      active = null
      setChecking(false)
      const lost = navigator.onLine === false && firstResult === 'unreachable' && result === 'unreachable'
      state = lost ? 'lost' : 'limited'
      setStatus(state)
      setRestored(false)
      // HTTP errors, redirects and slow responses do not prove device disconnection.
      publishStatus(state)
      schedule()
    }

    function onOffline() {
      if (offlineSignal && active) return
      offlineSignal = true
      cancel()
      check(false)
    }
    function onOnline() {
      if (document.hidden) return
      if (offlineSignal) cancel()
      offlineSignal = false
      if (navigator.onLine && state === 'lost') setDismissed(true)
      check(false)
    }
    function onVisibility() {
      if (document.hidden) {
        cancel()
        setChecking(false)
      } else if (state !== 'ok' || navigator.onLine === false || performance.now() - lastSuccess >= CHECK_INTERVAL) {
        check(false)
      } else schedule()
    }
    retryRef.current = () => {
      if (active) return
      retries = 0
      setAttempts(0)
      check(false)
    }

    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisibility)
    connectivity.addEventListener('service-ok', reachable)
    onVisibility()
    return () => {
      cancel()
      retryRef.current = null
      clearTimeout(toastTimer)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisibility)
      connectivity.removeEventListener('service-ok', reachable)
    }
  }, [])

  const manualRetry = () => retryRef.current?.()

  return (
    <>
      {status === 'limited' && <ConnectionNotice onRetry={manualRetry} />}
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
          <p className="muted">暂时无法连接商城，正在重试。如已付款，请先查询订单，勿重复支付。</p>
          <div className="offline-dots" aria-label="六点连接加载动画"><i/><i/><i/><i/><i/><i/></div>
          <p className="offline-retry-count" role="status" aria-live="polite">
            {exhausted ? '自动重连已完成' : checking ? '正在检测连接…' : '自动重连 ' + attempts + ' / ' + MAX_RETRIES + ' 次 · 每 12 秒一次'}
          </p>
          <button type="button" className="btn btn--primary" disabled={checking} onClick={manualRetry}>{checking ? '检测中…' : exhausted ? '再次手动连接' : '立即重新连接'}</button>
          <button type="button" className="btn btn--ghost" onClick={() => setDismissed(true)}>继续浏览当前页面</button>
        </div>
      </div>
      <div className={'net-restore-toast' + (restored ? ' show' : '')} role="status" aria-live="polite">✓ 网络已恢复，继续浏览</div>
    </>
  )
}