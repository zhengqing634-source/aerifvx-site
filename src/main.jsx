import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { initializeAndroidOta } from './services/androidOta'
import './styles/global.css'

// Confirm the bundled JavaScript starts successfully before any network work.
// OTA downloads are queued for the next app background/relaunch, never forced
// into the middle of an active checkout, login, or merchant workflow.
initializeAndroidOta()

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
