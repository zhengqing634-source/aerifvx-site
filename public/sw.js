const CACHE_NAME = 'aerifvx-static-v10'
const OFFLINE_URL = new URL('./offline.html', self.registration.scope).href
const RECONNECT_URL = new URL('./reconnect.js', self.registration.scope).href
const ICON_URL = new URL('./aerifvx-icon.svg', self.registration.scope).href

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    await cache.addAll([OFFLINE_URL, ICON_URL, RECONNECT_URL].map(url => new Request(url, { cache: 'reload' })))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((key) => key.startsWith('aerifvx-static-') && key !== CACHE_NAME).map((key) => caches.delete(key)))
    // Start document retrieval alongside worker startup on return visits.
    await self.registration.navigationPreload?.enable().catch(() => {})
    await self.clients.claim()
  })())
})

// Pages redirects offline.html to /offline. A navigation cannot use a
// redirected fetch response when the original request has redirect mode manual.
async function offlinePage() {
  const page = await caches.match(OFFLINE_URL, { cacheName: CACHE_NAME })
  if (!page || !page.redirected) return page
  return new Response(page.body, {status: page.status, headers: page.headers})
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Never cache API/auth/payment/order/license/download/OTA responses.
  if (/\/(?:auth|rest|functions|storage|updates)(?:\/|$)/i.test(url.pathname)) return

  if (url.href === RECONNECT_URL || url.href === ICON_URL) {
    event.respondWith(caches.match(request, { cacheName: CACHE_NAME }).catch(() => null).then(hit => hit || fetch(request)))
    return
  }
  if (request.mode === 'navigate') {
    // The offline page uses scope-relative resources. Keep explicit access denials intact.
    const root = new URL(self.registration.scope)
    if (url.pathname !== root.pathname && url.pathname !== root.pathname + 'index.html') return
    event.respondWith((async () => {
      const controller = new AbortController()
      let timer
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort()
          reject(new Error('Navigation timeout'))
        }, 18000)
      })
      try {
        const load = async () => {
          const preload = await event.preloadResponse?.catch(() => undefined)
          return preload || fetch(request, { signal: controller.signal })
        }
        const response = await Promise.race([timeout, load()])
        if (![502,503,504].includes(response.status) || response.headers.has('cf-mitigated')) return response
        return await offlinePage().catch(() => null) || response
      } catch {
        return await offlinePage() || Response.error()
      } finally {
        clearTimeout(timer)
      }
    })())
    return
  }

  // Only cache Vite's content-hashed static assets. User data and HTML stay network-only.
  const isHashedAsset = /\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:js|css|woff2?|svg|png|webp)$/i.test(url.pathname)
  const assetsPath = new URL('./assets/', self.registration.scope).pathname
  if (!isHashedAsset || !url.pathname.startsWith(assetsPath) || url.search ||
      request.headers.has('authorization') || request.headers.has('range')) return

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME).catch(() => null)
    const cached = cache && await cache.match(request).catch(() => null)
    if (cached) return cached
    let response = await fetch(request)
    // An older deployment could cache the HTML fallback under a module URL.
    // Refresh that specific wrong response once, preserving denials and challenges.
    if (response.status === 200 && response.type === 'basic' && !response.redirected &&
        !response.headers.has('cf-mitigated') && /\.(?:js|css)$/i.test(url.pathname) &&
        /text\/html/i.test(response.headers.get('content-type') || '') &&
        (await response.clone().text()).includes('id="ax-dawn"')) {
      response = await fetch(request, { cache: 'reload' })
    }
    if (cache && response.status === 200 &&
        !/\b(?:no-store|private|no-cache)\b/i.test(response.headers.get('cache-control') || '') &&
        response.type === 'basic' && !response.redirected &&
        !response.headers.has('cf-mitigated') && !/text\/html/i.test(response.headers.get('content-type') || '')) {
      try { event.waitUntil(cache.put(request, response.clone()).catch(() => {})) } catch { /* A full disk must not block the network response. */ }
    }
    return response
  })())
})
