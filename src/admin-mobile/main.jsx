import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter, Routes, Route, Navigate, Link } from 'react-router-dom'
import GameStoreAdmin from '../pages/GameStoreAdmin'
import MerchantPortal from '../pages/MerchantPortal'
import MerchantAdminLogin from '../pages/MerchantAdminLogin'
import SiteLegalNotice from '../components/SiteLegalNotice'
import '../styles/global.css'
import './admin.css'

function AdminHub() {
  return (
    <main className="admin-apk-hub">
      <header className="admin-apk-header">
        <span className="admin-apk-eyebrow">AERIFVX · MANAGEMENT</span>
        <h1>AeRifvX 管理中心</h1>
        <p>开发商管理、商家管理与商家入驻，统一安全入口。</p>
      </header>
      <section className="admin-apk-options" aria-label="管理功能入口">
        <Link className="admin-apk-card" to="/game-store-admin">
          <span className="admin-apk-number">01 / DEVELOPER</span>
          <strong>开发商管理员</strong>
          <span>平台订单、商家审核、商品目录、授权项目及管理功能</span>
          <b>进入管理中心 <i aria-hidden="true">↗</i></b>
        </Link>
        <Link className="admin-apk-card" to="/game-store-merchant">
          <span className="admin-apk-number">02 / MERCHANT</span>
          <strong>商家管理与入驻</strong>
          <span>商家注册、邮箱验证、店铺资料、商品、订单及文件管理</span>
          <b>进入商家中心 <i aria-hidden="true">↗</i></b>
        </Link>
        <Link className="admin-apk-card" to="/merchant-admin">
          <span className="admin-apk-number">03 / MERCHANT LOGIN</span>
          <strong>商家管理员登录</strong>
          <span>已入驻商家使用账号登录并进入所属店铺管理后台</span>
          <b>登录商家后台 <i aria-hidden="true">↗</i></b>
        </Link>
      </section>
      <p className="admin-apk-security">所有账号身份、审核状态与操作权限均由服务器验证。本应用不会绕过原有登录、人机验证或权限限制。</p>
      <SiteLegalNotice />
    </main>
  )
}

function AdminPageFrame({ children }) {
  return (
    <>
      <nav className="admin-apk-subnav" aria-label="管理中心导航">
        <button type="button" className="admin-apk-back" onClick={() => { window.location.hash = "#/" }}>← 返回管理中心</button>
      </nav>
      {children}
    </>
  )
}

function AdminApp() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<AdminHub />} />
        <Route path="/admin-hub" element={<AdminHub />} />
        <Route path="/game-store-admin" element={<AdminPageFrame><GameStoreAdmin /></AdminPageFrame>} />
        <Route path="/game-store-merchant" element={<AdminPageFrame><MerchantPortal /></AdminPageFrame>} />
        <Route path="/merchant-admin" element={<AdminPageFrame><MerchantAdminLogin /></AdminPageFrame>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AdminApp />
  </React.StrictMode>
)
