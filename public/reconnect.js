// Only public paths may move between sites. Never forward auth fragments or search params.
(() => {
  const links = document.querySelectorAll('[data-store-entry]')
  const path = location.hash.split('?')[0]
  const route = /^#\/(?:game-store(?:-admin|-merchant|-downloads)?|merchant-admin|buyer-account|buyer-password-recovery|merchant\/[a-zA-Z0-9_-]{1,90}(?:\/downloads)?)$/.test(path) ? path : ''
  for (const link of links) {
    if (link.origin === location.origin) link.hidden = true
    else link.hash = route
  }
  // Count from navigation start, including time spent waiting for HTML and scripts.
  const scene = document.querySelector('[data-connect-live]')
  if (scene && !/\/loading(?:\.html)?\/?$/.test(location.pathname)) {
    setTimeout(() => {
      if (!scene.isConnected) return
      scene.classList.add('ax-slow')
      scene.querySelector('.ax-state').textContent = '连接已超过 8 秒'
      scene.querySelector('.ax-foot p').textContent = '仍在连接，可重试或切换入口'
      scene.querySelector('[data-reconnect]').hidden = false
    }, Math.max(0, 8000 - performance.now()))
  }
  document.querySelector('[data-reconnect]')?.addEventListener('click', () => location.reload())
})()
