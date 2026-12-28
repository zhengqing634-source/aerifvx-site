import ConnectionNotice from './components/ConnectionNotice'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import App from './App'
import { initializeAndroidOta } from './services/androidOta'
import './styles/global.css'

// Confirm the bundled JavaScript starts successfully before any network work.
// OTA downloads are queued for the next app background/relaunch, never forced
// into the middle of an active checkout, login, or merchant workflow.
initializeAndroidOta()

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
    <ConnectionNotice />
  </React.StrictMode>
)
