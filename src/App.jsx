import React, { lazy, Suspense, useEffect } from 'react'
import {
  HashRouter,
  Routes,
  Route,
  useLocation,
  Navigate
} from 'react-router-dom'
import Preloader from './components/Preloader'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import SiteLegalNotice from './components/SiteLegalNotice'
import ScrollToTopButton from './components/ScrollToTopButton'
import ScrollProgress from './components/ScrollProgress'
import Toast from './components/Toast'
import RouteLoader from './components/RouteLoader'
import NetworkStatus from './components/NetworkStatus'
import GameStoreAdmin from './pages/GameStoreAdmin'
import ErrorBoundary from './components/ErrorBoundary'
import { getBuyerSession } from './services/buyerSession'

/**
 * 带自动重试的懒加载：网络抖动导致分包加载失败时，自动重试 2 次再交给错误边界
 */
function lazyWithRetry(factory, retries = 2) {
  return lazy(async () => {
    try {
      return await factory()
    } catch (err) {
      for (let i = 0; i < retries; i += 1) {
        await new Promise((r) => setTimeout(r, 900 * (i + 1)))
        try {
          return await factory()
        } catch {
          /* 继续重试 */
        }
      }
      throw err
    }
  })
}

const Home = lazyWithRetry(() => import('./pages/Home'))
const Crypto = lazyWithRetry(() => import('./pages/Crypto'))
const CryptoProject = lazyWithRetry(() => import('./pages/CryptoProject'))
const Shop = lazyWithRetry(() => import('./pages/Shop'))
const GameStore = lazyWithRetry(() => import('./pages/GameStore'))
const MerchantPortal = lazyWithRetry(() => import('./pages/MerchantPortal'))
const StoreDownloads = lazyWithRetry(() => import('./pages/StoreDownloads'))
const MerchantStorefront = lazyWithRetry(() => import('./pages/MerchantStorefront'))
const MerchantAdminLogin = lazyWithRetry(() => import('./pages/MerchantAdminLogin'))
const BuyerAccount = lazyWithRetry(() => import('./pages/BuyerAccount'))
const BuyerPasswordRecovery = lazyWithRetry(() => import('./pages/BuyerPasswordRecovery'))
const Web4 = lazyWithRetry(() => import('./pages/Web4'))
const Services = lazyWithRetry(() => import('./pages/Services'))
const ServiceDetail = lazyWithRetry(() => import('./pages/ServiceDetail'))
const About = lazyWithRetry(() => import('./pages/About'))
const Team = lazyWithRetry(() => import('./pages/Team'))
const News = lazyWithRetry(() => import('./pages/News'))
const NewsDetail = lazyWithRetry(() => import('./pages/NewsDetail'))
const Contact = lazyWithRetry(() => import('./pages/Contact'))
const Search = lazyWithRetry(() => import('./pages/Search'))
const Privacy = lazyWithRetry(() => import('./pages/Privacy'))
const NotFound = lazyWithRetry(() => import('./pages/NotFound'))

/** 路由切换：公开店铺始终可访问；后台页面在各自页面内执行登录校验。 */
function RouteShell() {
  const location = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  return (
    <ErrorBoundary resetKey={location.pathname}>
      <Suspense fallback={<RouteLoader />}>
        <div className="page-enter" key={location.pathname}>
          <Routes location={location}>
          <Route path="/" element={<Home />} />
          <Route path="/crypto" element={<Crypto />} />
          <Route path="/crypto/:slug" element={<CryptoProject />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/game-store" element={<GameStore />} />
          <Route path="/game-store-downloads" element={<StoreDownloads />} />
          <Route path="/game-store-merchant" element={<MerchantPortal />} />
          <Route path="/merchant-admin" element={<MerchantAdminLogin />} />
          <Route path="/buyer-account" element={<BuyerAccount />} />
          <Route path="/buyer-password-recovery" element={<BuyerPasswordRecovery />} />
          <Route path="/merchant/:slug/downloads" element={<StoreDownloads />} />
          <Route path="/merchant/:slug" element={<MerchantStorefront />} />
          <Route path="/game-store-admin" element={<GameStoreAdmin />} />
          <Route path="/web4" element={<Web4 />} />
          <Route path="/services" element={<Services />} />
          <Route path="/services/:slug" element={<ServiceDetail />} />
          <Route path="/about" element={<About />} />
          <Route path="/team" element={<Team />} />
          <Route path="/news" element={<News />} />
          <Route path="/news/:id" element={<NewsDetail />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/search" element={<Search />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/404" element={<NotFound />} />
          <Route path="*" element={<Navigate to="/404" replace />} />
          </Routes>
        </div>
      </Suspense>
    </ErrorBoundary>
  )
}

function AppChrome() {
  const location = useLocation()
  const [merchantSession, setMerchantSession] = React.useState(() => { try { return JSON.parse(localStorage.getItem('aerifvx_merchant_session') || 'null') } catch { return null } })
  useEffect(() => {
    const sync = () => { try { setMerchantSession(JSON.parse(localStorage.getItem('aerifvx_merchant_session') || 'null')) } catch { setMerchantSession(null) } }
    window.addEventListener('aerifvx-merchant-session', sync)
    return () => window.removeEventListener('aerifvx-merchant-session', sync)
  }, [])
  useEffect(() => {
    let active = true
    const restore = () => { if (document.visibilityState === 'hidden') return; getBuyerSession().catch(() => { /* 保留本地会话，网络恢复后继续续期 */ }) }
    restore()
    const timer = window.setInterval(restore, 60000)
    window.addEventListener('focus', restore)
    document.addEventListener('visibilitychange', restore)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', restore); document.removeEventListener('visibilitychange', restore) }
  }, [])
  useEffect(() => {
    const ua = navigator.userAgent || ''
    const brands = (navigator.userAgentData && navigator.userAgentData.brands) || []
    const isQuark = /Quark|QKBrowser|夸克/i.test(ua) || brands.some(item => /Quark|QKBrowser|夸克/i.test(item.brand || ''))
    const cores = Number(navigator.hardwareConcurrency || 0)
    const memory = Number(navigator.deviceMemory || 0)
    const lowPower = (cores > 0 && cores <= 4) || (memory > 0 && memory <= 4)
    document.documentElement.classList.toggle('arx-browser-lite', isQuark || lowPower)
    document.documentElement.classList.toggle('arx-browser-quark', isQuark)
    return () => {
      document.documentElement.classList.remove('arx-browser-lite', 'arx-browser-quark')
    }
  }, [])
  const privateMerchantPage = location.pathname === '/game-store-merchant' || location.pathname === '/game-store-admin' || location.pathname === '/merchant-admin' || location.pathname.startsWith('/merchant/')
  const isolatedMode = location.pathname.startsWith('/game-store') || location.pathname.startsWith('/merchant/') || (!!merchantSession?.access_token && privateMerchantPage)
  return <>
    {!isolatedMode && <><Preloader /><ScrollProgress /><Navbar /></>}
    <main><RouteShell /></main>
    {isolatedMode && <SiteLegalNotice />}
    {!isolatedMode && <><Footer /><ScrollToTopButton /><Toast /><NetworkStatus /></>}
  </>
}

export default function App() {
  return <HashRouter><AppChrome /></HashRouter>
}
