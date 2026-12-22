const CYCLE_MS = 2400
const CARD_SELECTOR = '.store-plan.selected, .store-checkout.has-selection'
const ANGLE_DEG = 19
const SLOPE = Math.tan(ANGLE_DEG * Math.PI / 180)
const startedAt = performance.now()
const tracked = new Map()
let measureFrame = 0

function clearRecord(card, record) {
  record.beam.remove()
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
      record = { beam, width: 0, height: 0 }
      tracked.set(card, record)
      resizeObserver.observe(card)
    }
    const bounds = card.getBoundingClientRect()
    record.width = bounds.width
    record.height = bounds.height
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
  for (const record of tracked.values()) {
    const { width, height, beam } = record
    if (!width || !height) continue
    const beamWidth = width * 0.28
    const x = -beamWidth + phase * (width + beamWidth * 2)
    beam.style.width = `${beamWidth}px`
    beam.style.height = `${height * 2.2}px`
    beam.style.top = `${-height * 0.6}px`
    beam.style.transform = `translate3d(${x}px,0,0) rotate(${ANGLE_DEG}deg)`
  }
  requestAnimationFrame(tick)
}

measureCards()
requestAnimationFrame(tick)
