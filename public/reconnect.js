// Public-route recovery only. Never forward auth tokens, query strings or private fragments.
(() => {
// Promote deferred CSS preloads once downloaded; do not leave the app on unstyled HTML.
  for (const link of document.querySelectorAll('link[rel="preload"][as="style"]')) {
    const activate = () => {
      link.rel = 'stylesheet'
      link.removeAttribute('as')
    }
    link.addEventListener('load', activate, { once: true })
    const resource = performance.getEntriesByName(link.href).at(-1)
    if (resource && resource.responseEnd > 0) activate()
  }

  const links = document.querySelectorAll('[data-store-entry]')
  const path = location.hash.split('?')[0]
  const route = /^#\/(?:game-store(?:-admin|-merchant|-downloads)?|merchant-admin|buyer-account|buyer-password-recovery|merchant\/[a-zA-Z0-9_-]{1,90}(?:\/downloads)?)$/.test(path) ? path : ''
  for (const link of links) {
    if (link.origin === location.origin) link.hidden = true
    else if (route) link.hash = route
  }

  const offlinePanel = document.querySelector('[data-offline-retry]')
  if (offlinePanel) {
    const status = offlinePanel.querySelector('[data-retry-status]')
    const count = offlinePanel.querySelector('[data-retry-count]')
    const progress = offlinePanel.querySelector('[data-retry-progress]')
    const note = offlinePanel.querySelector('[data-retry-note]')
    const button = offlinePanel.querySelector('[data-reconnect]')
    const maxAttempts = 8
    const intervalMs = 12000
    let attempts = 0
    let running = false
    let stopped = false
    let timer = null
    let activeController = null

    const target = new URL('./', location.href)
    target.hash = route

    async function probe() {
      if (running || stopped) return
      running = true
      activeController = new AbortController()
      const timeout = setTimeout(() => activeController?.abort(), 5000)
      try {
        const response = await fetch(target.href, {
          method: 'HEAD',
          cache: 'no-store',
          credentials: 'omit',
          redirect: 'follow',
          signal: activeController.signal
        })
        if (response.ok && !response.headers.has('cf-mitigated')) {
          stopped = true
          clearTimeout(timer)
          status.textContent = '网络已恢复，正在返回商城…'
          count.textContent = '连接成功'
          progress.style.width = '100%'
          note.textContent = '正在安全地重新载入商城页面。'
          location.replace(target.href)
          return
        }
      } catch {
        // Offline, blocked or timed out: continue with the bounded retry schedule.
      } finally {
        clearTimeout(timeout)
        activeController = null
        running = false
      }
    }

    function update() {
      count.textContent = `自动重连 ${attempts} / ${maxAttempts} 次 · 每 12 秒尝试一次`
      progress.style.width = `${(attempts / maxAttempts) * 100}%`
    }

    async function retry() {
      if (stopped || attempts >= maxAttempts) return
      attempts += 1
      status.textContent = `正在进行第 ${attempts} / ${maxAttempts} 次连接尝试…`
      update()
      button.disabled = true
      await probe()
      button.disabled = false
      if (stopped) return
      if (attempts >= maxAttempts) {
        stopped = true
        clearTimeout(timer)
        status.textContent = '自动重连已完成'
        count.textContent = '已尝试 8 / 8 次'
        note.textContent = '暂时仍无法连接。你可以手动重试，或使用上方备用服务器入口。'
        button.textContent = '再次手动连接'
        return
      }
      status.textContent = '连接暂未恢复，正在等待下一次尝试…'
    }

    function scheduleNext() {
      if (stopped || attempts >= maxAttempts) return
      timer = setTimeout(async () => {
        await retry()
        scheduleNext()
      }, intervalMs)
    }

    button.addEventListener('click', async () => {
      if (running) return
      if (stopped && attempts >= maxAttempts) {
        stopped = false
        attempts = 0
        update()
      }
      await retry()
      if (!stopped) {
        clearTimeout(timer)
        scheduleNext()
      }
    })

    update()
    scheduleNext()
    window.addEventListener('online', () => {
      if (!stopped && !running) probe()
    })
    return
  }

  // Live elapsed time: update once per second for the entire connection attempt.
  // There is intentionally no timeout warning, cutoff, or 8-second state change.
  const scene = document.querySelector('[data-connect-live]')
  if (scene && !/\/loading(?:\.html)?\/?$/.test(location.pathname)) {
    const elapsed = scene.querySelector('[data-connect-elapsed]')
    const startedAt = performance.now()
    const updateElapsed = () => {
      if (!scene.isConnected) {
        clearInterval(timer)
        return
      }
      const seconds = Math.floor((performance.now() - startedAt) / 1000)
      if (elapsed) elapsed.textContent = '连接耗时：' + seconds + ' 秒'
    }
    updateElapsed()
    const timer = setInterval(updateElapsed, 1000)
  }
  document.querySelector('[data-reconnect]')?.addEventListener('click', () => location.reload())
})()
