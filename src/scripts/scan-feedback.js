const PRODUCT_CYCLE_MS = 2600
const CHECKOUT_CYCLE_MS = 4600
const CARD_SELECTOR = '.store-plan.selected, .store-checkout'
const TARGET_SELECTOR = '.plan-index, h3, .plan-price, p, .plan-games span, .plan-select, h2, .store-label, .checkout-summary strong, .checkout-summary small, .store-create-order-copy strong, .store-create-order-copy span, .store-create-order-hint, .store-note, .store-account h3, .store-account p'
const ANGLE_DEG = 20
const SLOPE = Math.tan(ANGLE_DEG * Math.PI / 180)
const BEAM_HALF_WIDTH = 1.5
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')

if (!reduceMotion?.matches) {
  const startedAt = performance.now()
  const tracked = new Map()
  let measureFrame = 0

  function clearRecord(card, record) {
    record.beam.remove()
    for (const target of record.targets) {
      if (target.el.dataset.scanState) delete target.el.dataset.scanState
    }
    tracked.delete(card)
  }

  function measureCards() {
    measureFrame = 0
    const activeCards = new Set(document.querySelectorAll(CARD_SELECTOR))

    for (const [card, record] of tracked) {
      if (!card.isConnected || !activeCards.has(card)) clearRecord(card, record)
    }

    for (const card of activeCards) {
      let record = tracked.get(card)
      if (!record) {
        const beam = document.createElement('span')
        beam.className = 'aerifvx-scan-beam'
        beam.setAttribute('aria-hidden', 'true')
        card.appendChild(beam)
        record = {
          beam,
          bounds: null,
          targets: [],
          cycleMs: card.matches('.store-plan') ? PRODUCT_CYCLE_MS : CHECKOUT_CYCLE_MS
        }
        tracked.set(card, record)
        resizeObserver.observe(card)
      }

      const bounds = card.getBoundingClientRect()
      record.bounds = { width: bounds.width, height: bounds.height }
      record.targets = [...card.querySelectorAll(TARGET_SELECTOR)]
        .filter(el => el.getClientRects().length)
        .map(el => {
          const rect = el.getBoundingClientRect()
          return {
            el,
            x: rect.left + rect.width / 2 - bounds.left,
            y: rect.top + rect.height / 2 - bounds.top,
            halfWidth: rect.width / 2,
            halfHeight: rect.height / 2
          }
        })
    }
  }

  function scheduleMeasure() {
    if (!measureFrame) measureFrame = requestAnimationFrame(measureCards)
  }

  const resizeObserver = new ResizeObserver(scheduleMeasure)
  const mutationObserver = new MutationObserver(scheduleMeasure)
  mutationObserver.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class']
  })

  function tick(now) {
    for (const [card, record] of tracked) {
      const { width, height } = record.bounds || {}
      if (!width || !height) continue

      const phase = ((now - startedAt) % record.cycleMs) / record.cycleMs
      const margin = height * SLOPE * 0.75 + 18
      const x = -margin + phase * (width + margin * 2)
      record.beam.style.transform = `translate3d(${x}px,0,0) rotate(${ANGLE_DEG}deg)`

      for (const target of record.targets) {
        const projectedX = x + (height / 2 - target.y) * SLOPE
        const delta = projectedX - target.x
        const extent = target.halfWidth + target.halfHeight * SLOPE + BEAM_HALF_WIDTH
        let state = ''

        if (delta >= -extent && delta < -BEAM_HALF_WIDTH) state = 'approach'
        else if (Math.abs(delta) <= BEAM_HALF_WIDTH) state = 'hit'
        else if (delta > BEAM_HALF_WIDTH && delta <= extent) state = 'passed'

        if (target.el.dataset.scanState !== state) {
          if (state) target.el.dataset.scanState = state
          else delete target.el.dataset.scanState
        }
      }
    }

    requestAnimationFrame(tick)
  }

  measureCards()
  requestAnimationFrame(tick)
}
