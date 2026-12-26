const CACHE_NAME = 'aerifvx-static-v1'
const OFFLINE_URL = new URL('./offline.html', self.registration.scope).href
const ICON_URL = new URL('./aerifvx-icon.svg', self.registration.scope).href

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    await cache.addAll([OFFLINE_URL, ICON_URL])
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((key) => key.startsWith('aerifvx-static-') && key !== CACHE_NAME).map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Never cache API/auth/payment/order/license/download/OTA responses.
  if (/\/(?:auth|rest|functions|storage|updates)(?:\/|$)/i.test(url.pathname)) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => {
      const cached = await caches.match(OFFLINE_URL)
      return cached || Response.error()
    }))
    return
  }

  // Only cache Vite's content-hashed static assets. User data and HTML stay network-only.
  const isHashedAsset = /\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:js|css|woff2?|svg|png|webp)$/i.test(url.pathname)
  if (!isHashedAsset) return

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME)
    const cached = await cache.match(request)
    if (cached) return cached
    const response = await fetch(request)
    if (response.ok && response.type === 'basic') await cache.put(request, response.clone())
    return response
  })())
})
