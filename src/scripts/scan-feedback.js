const CYCLE_MS = 4600
const CARD_SELECTOR = '.store-plan.selected, .store-checkout'
const ALL_CARD_SELECTOR = '.store-plan, .store-checkout'
const TARGET_SELECTOR = '.plan-index, h3, .plan-price, p, .plan-games span, .plan-select, h2, .store-label, .checkout-summary strong, .checkout-summary small, .store-create-order-copy strong, .store-create-order-copy span, .store-create-order-hint, .store-note, .store-account h3, .store-account p'
const ANGLE_DEG = 20
const SLOPE = Math.tan(ANGLE_DEG * Math.PI / 180)
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')

if (!reduceMotion?.matches) {
  const startedAt = performance.now()
  const tracked = new Map()
  let measureFrame = 0

  function clearRecord(card, record) {
    record.beam.remove()
    for (const target of record.targets) {
      if (target.dataset.scanState) delete target.dataset.scanState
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
        record = { beam, bounds: null, targets: [] }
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
            y: rect.top + rect.height / 2 - bounds.top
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
    const phase = ((now - startedAt) % CYCLE_MS) / CYCLE_MS

    for (const [card, record] of tracked) {
      const { width, height } = record.bounds || {}
      if (!width || !height) continue

      const margin = height * SLOPE * 0.75 + 18
      const x = -margin + phase * (width + margin * 2)
      record.beam.style.transform = `translate3d(${x}px,0,0) rotate(${ANGLE_DEG}deg)`

      const hitRange = 8
      const approachRange = Math.max(34, width * 0.13)
      const passedRange = Math.max(30, width * 0.11)

      for (const target of record.targets) {
        const projectedX = x + (record.bounds.height / 2 - target.y) * SLOPE
        const delta = projectedX - target.x
        let state = ''
        if (Math.abs(delta) <= hitRange) state = 'hit'
        else if (delta < -hitRange && delta >= -approachRange) state = 'approach'
        else if (delta > hitRange && delta <= passedRange) state = 'passed'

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
