import React, { useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import GameStore from '../pages/GameStore'
import StoreDownloads from '../pages/StoreDownloads'
import MerchantStorefront from '../pages/MerchantStorefront'
import BuyerAccount from '../pages/BuyerAccount'
import BuyerPasswordRecovery from '../pages/BuyerPasswordRecovery'
import GameStoreAdmin from '../pages/GameStoreAdmin'
import MerchantPortal from '../pages/MerchantPortal'
import MerchantAdminLogin from '../pages/MerchantAdminLogin'
import SiteLegalNotice from '../components/SiteLegalNotice'
import '../styles/global.css'

// Keep the same page-transition and outer document structure used by AppChrome
// on the desktop website. Only the route set is narrowed for the standalone APK.
function AdminRouteShell() {
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  return (
    <div className="page-enter" key={location.pathname}>
      <Routes location={location}>
        <Route path="/" element={<Navigate to="/game-store" replace />} />
        <Route path="/admin-hub" element={<Navigate to="/game-store-admin" replace />} />
        <Route path="/game-store" element={<GameStore />} />
        <Route path="/game-store-downloads" element={<StoreDownloads />} />
        <Route path="/merchant/:slug/downloads" element={<StoreDownloads />} />
        <Route path="/merchant/:slug" element={<MerchantStorefront />} />
        <Route path="/buyer-account" element={<BuyerAccount />} />
        <Route path="/buyer-password-recovery" element={<BuyerPasswordRecovery />} />
        <Route path="/game-store-admin" element={<GameStoreAdmin />} />
        <Route path="/game-store-merchant" element={<MerchantPortal />} />
        <Route path="/merchant-admin" element={<MerchantAdminLogin />} />
        <Route path="*" element={<Navigate to="/game-store" replace />} />
      </Routes>
    </div>
  )
}

function AdminApp() {
  return (
    <HashRouter>
      <main>
        <AdminRouteShell />
      </main>
      <SiteLegalNotice />
    </HashRouter>
  )
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AdminApp />
  </React.StrictMode>
)
