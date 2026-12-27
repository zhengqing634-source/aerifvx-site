import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import GameStoreAdmin from '../pages/GameStoreAdmin'
import MerchantPortal from '../pages/MerchantPortal'
import MerchantAdminLogin from '../pages/MerchantAdminLogin'
import SiteLegalNotice from '../components/SiteLegalNotice'
import '../styles/global.css'

function AdminApp() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/game-store-admin" replace />} />
        <Route path="/admin-hub" element={<Navigate to="/game-store-admin" replace />} />
        <Route path="/game-store-admin" element={<><GameStoreAdmin /><SiteLegalNotice /></>} />
        <Route path="/game-store-merchant" element={<><MerchantPortal /><SiteLegalNotice /></>} />
        <Route path="/merchant-admin" element={<><MerchantAdminLogin /><SiteLegalNotice /></>} />
        <Route path="*" element={<Navigate to="/game-store-admin" replace />} />
      </Routes>
    </HashRouter>
  )
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AdminApp />
  </React.StrictMode>
)
