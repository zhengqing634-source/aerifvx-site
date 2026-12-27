import React, { useEffect, useRef, useState } from 'react'
import { NavLink, Link, useLocation } from 'react-router-dom'
import { BrandMark } from './BrandMark'
import ThemeToggle from './ThemeToggle'
import { company } from '../data/siteData'

const NAV_ITEMS = [
  { to: '/home', label: '首页', idx: '01' },
  { to: '/crypto', label: '加密生态', idx: '02' },
  { to: '/web4', label: 'Web4 技术', idx: '03' },
  { to: '/game-store', label: '游戏商城', idx: '04' },
  { to: '/services', label: '技术服务', idx: '05' },
  { to: '/about', label: '企业介绍', idx: '06' },
  { to: '/team', label: '核心团队', idx: '07' },
  { to: '/news', label: '公告中心', idx: '08' },
  { to: '/search', label: '站内搜索', idx: '09' }
]

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const burgerRef = useRef(null)
  const menuRef = useRef(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // 路由切换时关闭移动菜单
  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  // 移动菜单打开时锁定滚动，并在关闭时恢复页面原有设置
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    if (open) document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  // 键盘可访问性：打开后聚焦首项、支持 Esc 关闭，并将 Tab 焦点限制在菜单内
  useEffect(() => {
    if (!open) return undefined
    const panel = menuRef.current
    const getFocusable = () => Array.from(panel?.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])') || [])
      .filter((element) => !element.hasAttribute('disabled') && element.getAttribute('aria-hidden') !== 'true')
    const focusFrame = window.requestAnimationFrame(() => getFocusable()[0]?.focus())
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        return
      }
      if (event.key !== 'Tab') return
      const items = getFocusable()
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.cancelAnimationFrame(focusFrame)
      document.removeEventListener('keydown', onKeyDown)
      burgerRef.current?.focus()
    }
  }, [open])

  return (
    <>
      <header className={`nav${scrolled ? ' scrolled' : ''}`}>
        <div className="nav-inner">
          <Link to="/home" className="brand" aria-label={`${company.brand} 首页`}>
            <BrandMark size={28} />
            <span>{company.brand}</span>
          </Link>

          <nav className="nav-links" aria-label="主导航">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="nav-cta" style={{ gap: '0.75rem', alignItems: 'center' }}>
            <ThemeToggle />
            <Link to="/contact" className="btn btn--primary" style={{ padding: '0.72em 1.5em', fontSize: '0.82rem' }}>
              联系我们
            </Link>
          </div>

          <button
            ref={burgerRef}
            type="button"
            className={`nav-burger${open ? ' open' : ''}`}
            aria-label={open ? '关闭菜单' : '打开菜单'}
            aria-controls="aerifvx-mobile-navigation"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <span /><span /><span />
          </button>
        </div>
      </header>

      <div id="aerifvx-mobile-navigation" ref={menuRef} className={`mobile-panel${open ? ' open' : ''}`} aria-hidden={!open} inert={!open ? '' : undefined} role="dialog" aria-modal="true" aria-label="移动端主导航">
        <nav className="mobile-links" aria-label="移动端导航">
          {NAV_ITEMS.map((item, i) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              style={{ '--i': i }}
              onClick={() => setOpen(false)}
              className={({ isActive }) => `mobile-link${isActive ? ' active' : ''}`}
            >
              <span className="idx">{item.idx}</span>
              {item.label}
            </NavLink>
          ))}
          <NavLink to="/contact" style={{ '--i': NAV_ITEMS.length }} onClick={() => setOpen(false)} className="mobile-link">
            <span className="idx">10</span>
            联系我们
          </NavLink>
        </nav>
        <div className="mobile-foot">
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <ThemeToggle />
            <span className="fine">切换主题</span>
          </div>
          <p className="fine">{company.slogan}</p>
          <p className="fine">© {new Date().getFullYear()} {company.fullName}</p>
        </div>
      </div>
    </>
  )
}
