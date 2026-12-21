const PRODUCT_CARD_SELECTOR = '.store-grid button.store-plan'
const CHECKOUT_SELECTOR = '.store-checkout'
const REDUCED_MOTION = window.matchMedia?.('(prefers-reduced-motion: reduce)')

if (!REDUCED_MOTION?.matches) {
  const random = (min, max) => min + Math.random() * (max - min)

  function addLayer(card, kind, count) {
    if (card.querySelector(`.aerifvx-atmosphere--${kind}`)) return
    const layer = document.createElement('div')
    layer.className = `aerifvx-atmosphere aerifvx-atmosphere--${kind}`
    layer.setAttribute('aria-hidden', 'true')

    for (let index = 0; index < count; index += 1) {
      const particle = document.createElement('span')
      particle.className = kind === 'leaves' ? 'aerifvx-falling-leaf' : 'aerifvx-falling-note'
      particle.style.setProperty('--fall-x', `${random(4, 96).toFixed(2)}%`)
      particle.style.setProperty('--fall-duration', `${random(kind === 'leaves' ? 7.5 : 8.5, kind === 'leaves' ? 13.5 : 15.5).toFixed(2)}s`)
      particle.style.setProperty('--fall-delay', `-${random(0, 14).toFixed(2)}s`)
      particle.style.setProperty('--fall-drift', `${random(-58, 58).toFixed(0)}px`)
      particle.style.setProperty('--fall-spin', `${random(-260, 260).toFixed(0)}deg`)
      particle.style.setProperty('--fall-sway', `${random(1.8, 3.8).toFixed(2)}s`)
      if (kind === 'leaves') {
        particle.style.setProperty('--leaf-hue', `${random(78, 116).toFixed(0)}deg`)
        particle.style.setProperty('--leaf-scale', random(.72, 1.18).toFixed(2))
      } else {
        particle.style.setProperty('--note-tilt', `${random(-24, 24).toFixed(0)}deg`)
        particle.style.setProperty('--note-scale', random(.72, 1.08).toFixed(2))
        particle.innerHTML = '<span class="aerifvx-note-seal">¥</span><span class="aerifvx-note-line"></span><span class="aerifvx-note-corner"></span>'
      }
      layer.appendChild(particle)
    }
    card.prepend(layer)
  }

  function decorate() {
    document.querySelectorAll(PRODUCT_CARD_SELECTOR).forEach(card => addLayer(card, 'leaves', 7))
    document.querySelectorAll(CHECKOUT_SELECTOR).forEach(card => addLayer(card, 'notes', 12))
  }

  decorate()
  const observer = new MutationObserver(decorate)
  observer.observe(document.documentElement, { childList: true, subtree: true })
}
