import { useEffect } from 'react'

const INTERACTIVE = [
  '.store-v2-tools .store-v2-logout',
  '.store-v2-tools .store-theme-toggle',
  '.store-v2-actionbar a',
  '.store-v2-filter button',
  '.store-v2-methods button',
  '.store-v2-submit',
  '.store-v2-order-actions button',
  '.store-v2-files > button',
  '.store-v2-modal-close'
].join(',')

function isReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

function setPointerPosition(element, event) {
  const rect = element.getBoundingClientRect()
  const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left))
  const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top))
  element.style.setProperty('--arx-ripple-x', (x / Math.max(1, rect.width) * 100).toFixed(2) + '%')
  element.style.setProperty('--arx-ripple-y', (y / Math.max(1, rect.height) * 100).toFixed(2) + '%')
}

export default function useStoreInteractionEffects() {
  useEffect(() => {
    const root = document.querySelector('.store-v2')
    if (!root) return undefined
    let pointerTarget = null
    const findTarget = event => {
      const target = event.target instanceof Element ? event.target.closest(INTERACTIVE) : null
      return target && root.contains(target) && !target.disabled ? target : null
    }
    const onPointerMove = event => {
      if (event.pointerType !== 'mouse' || isReducedMotion()) return
      const target = findTarget(event)
      if (pointerTarget && pointerTarget !== target) pointerTarget.classList.remove('arx-pointer-active')
      pointerTarget = target
      if (!target) return
      setPointerPosition(target, event)
      target.classList.add('arx-pointer-active')
    }
    const onPointerDown = event => {
      if (isReducedMotion()) return
      const target = findTarget(event)
      if (!target) return
      setPointerPosition(target, event)
      target.classList.remove('arx-ripple-active')
      // Restart only the pressed control's ripple; no React state or timeout.
      void target.offsetWidth
      target.classList.add('arx-ripple-active')
    }
    const onAnimationEnd = event => {
      if (event.animationName === 'arxStoreControlRipple') event.target.classList.remove('arx-ripple-active')
    }
    const onPointerLeave = () => {
      pointerTarget?.classList.remove('arx-pointer-active')
      pointerTarget = null
    }
    root.addEventListener('pointermove', onPointerMove, { passive: true })
    root.addEventListener('pointerdown', onPointerDown, { passive: true })
    root.addEventListener('animationend', onAnimationEnd, true)
    root.addEventListener('pointerleave', onPointerLeave)
    return () => {
      root.removeEventListener('pointermove', onPointerMove)
      root.removeEventListener('pointerdown', onPointerDown)
      root.removeEventListener('animationend', onAnimationEnd, true)
      root.removeEventListener('pointerleave', onPointerLeave)
      pointerTarget?.classList.remove('arx-pointer-active')
    }
  }, [])
}
