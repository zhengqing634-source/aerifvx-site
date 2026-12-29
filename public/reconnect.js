// Only public paths may move between sites. Never forward auth fragments or search params.
(() => {
  const links = document.querySelectorAll('[data-store-entry]')
  const path = location.hash.split('?')[0]
  const route = /^#\/(?:game-store(?:-admin|-merchant|-downloads)?|merchant-admin|buyer-account|buyer-password-recovery|merchant\/[a-zA-Z0-9_-]{1,90}(?:\/downloads)?)$/.test(path) ? path : ''
  for (const link of links) {
    if (link.origin === location.origin) link.hidden = true
    else link.hash = route
  }
  document.querySelector('[data-reconnect]')?.addEventListener('click', () => location.reload())
})()
