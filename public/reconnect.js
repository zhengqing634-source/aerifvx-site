// Public-route recovery only. Never forward auth tokens, query strings or private fragments.
(() => {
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
    const initialNote = note.textContent
    const initialButton = button.textContent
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
      const timeout = setTimeout(() => activeController?.abort(), 10000)
      try {
        const response = await fetch(target.href, {
          method: 'GET',
          referrerPolicy: 'no-referrer',
          cache: 'no-store',
          credentials: 'omit',
          redirect: 'error',
          signal: activeController.signal
        })
        // Verify the actual app document. Some networks reject HEAD, and
        // captive portals may answer GET with a completely unrelated page.
        if (response.ok && !response.headers.has('cf-mitigated') &&
            (await response.text()).includes('id="ax-dawn"')) {
          stopped = true
          clearTimeout(timer)
          status.textContent = '网络已恢复，正在返回商城…'
          count.textContent = '连接成功'
          progress.style.width = '100%'
          note.textContent = '正在安全地重新载入商城页面。'
          // A fragment-only replacement leaves the offline document mounted.
          if (/\/offline(?:\.html)?\/?$/.test(location.pathname)) location.replace(target.href)
          else location.reload()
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
      if (running || stopped || attempts >= maxAttempts) return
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

    function scheduleNext(delay = intervalMs) {
      clearTimeout(timer)
      if (stopped || attempts >= maxAttempts) return
      timer = setTimeout(async () => {
        await retry()
        scheduleNext()
      }, delay)
    }

    button.addEventListener('click', async () => {
      if (running || (stopped && attempts < maxAttempts)) return
      clearTimeout(timer)
      if (stopped && attempts >= maxAttempts) {
        stopped = false
        attempts = 0
        note.textContent = initialNote
        button.textContent = initialButton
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
      if (running) return
      if (!stopped) scheduleNext(1000)
    })
    return
  }

  // Live elapsed time: update once per second for the entire connection attempt.
  // There is intentionally no timeout warning, cutoff, or 8-second state change.
  const scene = document.querySelector('[data-connect-live]')
  if (scene && !/\/loading(?:\.html)?\/?$/.test(location.pathname)) {
    const elapsed = scene.querySelector('[data-connect-elapsed]')
    const updateElapsed = () => {
      if (!scene.isConnected) {
        clearInterval(timer)
        return
      }
      const seconds = Math.floor(performance.now() / 1000)
      if (elapsed) elapsed.textContent = '连接耗时：' + seconds + ' 秒'
    }
    updateElapsed()
    const timer = setInterval(updateElapsed, 1000)
  }
  document.querySelector('[data-reconnect]')?.addEventListener('click', () => location.reload())
})()
