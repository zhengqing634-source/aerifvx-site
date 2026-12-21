const CYCLE_MS = 4600
const CARD_SELECTOR = '.store-plan, .store-checkout'
const TARGET_SELECTOR = '.store-plan .plan-index, .store-plan h3, .store-plan .plan-price, .store-plan p, .store-plan .plan-games span, .store-plan .plan-select, .store-checkout h2, .store-checkout .store-label, .store-checkout .checkout-summary strong, .store-checkout .checkout-summary small, .store-checkout .store-create-order-copy strong, .store-checkout .store-create-order-copy span, .store-checkout .store-create-order-hint, .store-checkout .store-note, .store-checkout .store-account h3, .store-checkout .store-account p'
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')

if (!reduceMotion?.matches) {
  const startedAt = performance.now()
  const tracked = new Map()

  function syncCards() {
    document.querySelectorAll(CARD_SELECTOR).forEach(card => {
      if (!tracked.has(card)) {
        const beam = document.createElement('span')
        beam.className = 'aerifvx-scan-beam'
        beam.setAttribute('aria-hidden', 'true')
        card.appendChild(beam)
        tracked.set(card, { beam, targets: [] })
      }
      const record = tracked.get(card)
      record.targets = [...card.querySelectorAll(TARGET_SELECTOR)].filter(el => el.getClientRects().length)
    })
    for (const [card] of tracked) {
      if (!card.isConnected) tracked.delete(card)
    }
  }

  function tick(now) {
    syncCards()
    const phase = ((now - startedAt) % CYCLE_MS) / CYCLE_MS
    for (const [card, record] of tracked) {
      const bounds = card.getBoundingClientRect()
      if (!bounds.width || !bounds.height) continue
      const x = (phase * 1.12 - 0.06) * bounds.width
      record.beam.style.transform = `translate3d(${x}px,0,0)`
      const hitRange = Math.max(9, bounds.width * 0.018)
      const approachRange = bounds.width * 0.16
      const passedRange = bounds.width * 0.12

      for (const target of record.targets) {
        const rect = target.getBoundingClientRect()
        const center = rect.left + rect.width / 2 - bounds.left
        const delta = x - center
        let state = ''
        if (Math.abs(delta) <= hitRange) state = 'hit'
        else if (delta < -hitRange && delta >= -approachRange) state = 'approach'
        else if (delta > hitRange && delta <= passedRange) state = 'passed'
        if (target.dataset.scanState !== state) {
          if (state) target.dataset.scanState = state
          else delete target.dataset.scanState
        }
      }
    }
    requestAnimationFrame(tick)
  }

  syncCards()
  requestAnimationFrame(tick)
  const observer = new MutationObserver(syncCards)
  observer.observe(document.documentElement, { childList: true, subtree: true })
}
