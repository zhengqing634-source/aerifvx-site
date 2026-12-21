const PRODUCT_CARD_SELECTOR = '.store-grid button.store-plan'
const CHECKOUT_SELECTOR = '.store-checkout'
const REDUCED_MOTION = window.matchMedia?.('(prefers-reduced-motion: reduce)')

if (!REDUCED_MOTION?.matches) {
  const random = (min, max) => min + Math.random() * (max - min)
  const leafKinds = ['maple', 'ginkgo', 'oak', 'willow', 'round']
  const noteKinds = ['jade', 'blue', 'rose', 'gold', 'mint']

  function addLayer(card, kind, count) {
    if (card.querySelector(`.aerifvx-atmosphere--${kind}`)) return
    const layer = document.createElement('div')
    layer.className = `aerifvx-atmosphere aerifvx-atmosphere--${kind}`
    layer.setAttribute('aria-hidden', 'true')

    for (let index = 0; index < count; index += 1) {
      const particle = document.createElement('span')
      if (kind === 'leaves') {
        const leafKind = leafKinds[index % leafKinds.length]
        particle.className = `aerifvx-falling-leaf aerifvx-falling-leaf--${leafKind}`
        particle.style.setProperty('--leaf-hue', `${random(-8, 8).toFixed(0)}deg`)
        particle.style.setProperty('--leaf-scale', random(.62, 1.34).toFixed(2))
      } else {
        const noteKind = noteKinds[index % noteKinds.length]
        particle.className = `aerifvx-falling-note aerifvx-falling-note--${noteKind}`
        particle.style.setProperty('--note-tilt', `${random(-32, 32).toFixed(0)}deg`)
        particle.style.setProperty('--note-scale', random(.68, 1.16).toFixed(2))
        particle.innerHTML = '<span class="aerifvx-note-seal">¥</span><span class="aerifvx-note-line"></span><span class="aerifvx-note-corner"></span>'
      }
      particle.style.setProperty('--fall-x', `${random(2, 98).toFixed(2)}%`)
      particle.style.setProperty('--fall-duration', `${random(kind === 'leaves' ? 8.5 : 9, kind === 'leaves' ? 16 : 17).toFixed(2)}s`)
      particle.style.setProperty('--fall-delay', `-${random(0, 17).toFixed(2)}s`)
      particle.style.setProperty('--fall-drift', `${random(-76, 76).toFixed(0)}px`)
      particle.style.setProperty('--fall-spin', `${random(-360, 360).toFixed(0)}deg`)
      particle.style.setProperty('--fall-sway', `${random(1.8, 4.8).toFixed(2)}s`)
      layer.appendChild(particle)
    }
    card.prepend(layer)
  }

  function decorate() {
    // 39 leaves = 457% more than the original 7 per product card.
    document.querySelectorAll(PRODUCT_CARD_SELECTOR).forEach(card => addLayer(card, 'leaves', 39))
    // 66 notes = 450% more than the original 12 on the checkout panel.
    document.querySelectorAll(CHECKOUT_SELECTOR).forEach(card => addLayer(card, 'notes', 66))
  }

  decorate()
  const observer = new MutationObserver(decorate)
  observer.observe(document.documentElement, { childList: true, subtree: true })
}
