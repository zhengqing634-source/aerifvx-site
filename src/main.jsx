import React from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import App from './App'
import './styles/global.css'

// Vite places the real stylesheet after the splash. Retire only matching hints.
const activeStyles = new Set(Array.from(document.querySelectorAll('link[rel="stylesheet"]'), link => link.href))
for (const hint of document.querySelectorAll('link[rel="preload"][as="style"]')) {
  if (activeStyles.has(hint.href)) hint.remove()
}

// Load optional brand web fonts after the first render. System font fallbacks
// remain available immediately, so a slow/unreachable Google Fonts edge cannot
// hold the storefront or any route behind a render-blocking stylesheet.
function scheduleOptionalWebFonts() {
  // The storefront uses system CJK fonts. Avoid a late font swap on small connections.
  if (/^#?\/?(?:game-store(?:-admin|-merchant|-downloads)?|merchant(?:-admin|\/[^?]+)?)?\/?$/.test(location.hash.split('?')[0])) return
  const connection = navigator.connection
  if (connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType)) return
  const load = () => {
    if (document.querySelector('link[data-aerifvx-web-fonts]')) return
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://fonts.googleapis.com/css2?family=Sora:wght@200;300;400;500;600;700;800&family=Manrope:wght@300;400;500;600;700;800&family=Noto+Sans+SC:wght@300;400;500;700&display=swap'
    link.media = 'print'
    link.dataset.aerifvxWebFonts = 'true'
    link.onload = () => { link.media = 'all' }
    document.head.appendChild(link)
  }
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(load, { timeout: 2500 })
  } else {
    window.setTimeout(load, 1200)
  }
}
// Never compete with the route styles, consent panel or the initial catalog.
window.addEventListener('aerifvx-page-ready', scheduleOptionalWebFonts, { once: true })

// Confirm the bundled JavaScript starts successfully before any network work.
// OTA downloads are queued for the next app background/relaunch, never forced
// into the middle of an active checkout, login, or merchant workflow.
if (Capacitor.isNativePlatform()) {
  import('./services/androidOta').then(m => m.initializeAndroidOta()).catch(() => {})
}

// Register a conservative web-only service worker in production. It caches only
// content-hashed static assets and never stores account, commerce or OTA responses.
if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const appBase = new URL('./', document.baseURI)
    navigator.serviceWorker.register(new URL('sw.js', appBase), { scope: appBase.pathname })
      .catch((error) => console.warn('[AeRifvX PWA] Service worker registration skipped', error))
  }, { once: true })
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
