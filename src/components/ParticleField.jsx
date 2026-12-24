import React, { useEffect, useRef } from 'react'

/**
 * 高性能粒子 / 微光背景：
 * - 粒子数量按视口面积自适应
 * - 手机降低 DPR、粒子数与帧率
 * - 离开视口或页面进入后台时暂停绘制
 * - prefers-reduced-motion 时不启动动画
 */
export default function ParticleField({ density = 0.00009, speed = 0.12, link = true }) {
  const ref = useRef(null)

  useEffect(() => {
    const canvas = ref.current
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const coarsePointer = window.matchMedia('(pointer: coarse)').matches
    const fpsInterval = 1000 / (coarsePointer ? 30 : 40)
    const maxParticles = coarsePointer ? 84 : 140
    const minParticles = coarsePointer ? 18 : 28
    const linkDistance = coarsePointer ? 9000 : 12000
    let raf = null
    let particles = []
    let w = 0
    let h = 0
    let dpr = 1
    let last = 0
    let inViewport = !('IntersectionObserver' in window)
    let pageVisible = !document.hidden

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect()
      if (!rect) return
      w = Math.max(1, rect.width)
      h = Math.max(1, rect.height)
      dpr = Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.5 : 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const count = Math.min(maxParticles, Math.max(minParticles, Math.round(w * h * density)))
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.7 + 0.35,
        vx: (Math.random() - 0.5) * speed,
        vy: (Math.random() - 0.5) * speed,
        a: Math.random() * 0.5 + 0.12
      }))
      ctx.clearRect(0, 0, w, h)
    }

    const draw = (ts) => {
      raf = null
      if (!inViewport || !pageVisible) return
      if (ts - last >= fpsInterval) {
        last = ts
        ctx.clearRect(0, 0, w, h)
        for (const p of particles) {
          p.x += p.vx
          p.y += p.vy
          if (p.x < -8) p.x = w + 8
          if (p.x > w + 8) p.x = -8
          if (p.y < -8) p.y = h + 8
          if (p.y > h + 8) p.y = -8

          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.fillStyle = `rgba(160, 205, 250, ${p.a})`
          ctx.fill()
        }

        if (link) {
          for (let i = 0; i < particles.length; i++) {
            for (let j = i + 1; j < particles.length; j++) {
              const a = particles[i]
              const b = particles[j]
              const dx = a.x - b.x
              const dy = a.y - b.y
              const dist = dx * dx + dy * dy
              if (dist < linkDistance) {
                const alpha = (1 - dist / linkDistance) * 0.12
                ctx.beginPath()
                ctx.moveTo(a.x, a.y)
                ctx.lineTo(b.x, b.y)
                ctx.strokeStyle = `rgba(143, 199, 255, ${alpha})`
                ctx.lineWidth = 0.7
                ctx.stroke()
              }
            }
          }
        }
      }
      raf = requestAnimationFrame(draw)
    }

    const syncLoop = () => {
      if (inViewport && pageVisible && raf === null) {
        last = 0
        raf = requestAnimationFrame(draw)
      } else if ((!inViewport || !pageVisible) && raf !== null) {
        cancelAnimationFrame(raf)
        raf = null
      }
    }
    const onVisibilityChange = () => {
      pageVisible = !document.hidden
      syncLoop()
    }
    const onResize = () => {
      resize()
      syncLoop()
    }

    resize()
    const observer = 'IntersectionObserver' in window
      ? new IntersectionObserver(([entry]) => {
          inViewport = entry.isIntersecting
          syncLoop()
        }, { threshold: 0 })
      : null
    observer?.observe(canvas)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('resize', onResize, { passive: true })
    syncLoop()

    return () => {
      if (raf !== null) cancelAnimationFrame(raf)
      observer?.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('resize', onResize)
    }
  }, [density, speed, link])

  return <canvas ref={ref} className="particle-canvas" aria-hidden="true" />
}
