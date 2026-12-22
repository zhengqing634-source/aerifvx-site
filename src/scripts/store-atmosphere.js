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
      particle.style.setProperty('--fall-distance', `${Math.max(card.getBoundingClientRect().height + 48, 320).toFixed(0)}px`)
      particle.style.setProperty('--fall-duration', `${random(kind === 'leaves' ? 8.5 : 9, kind === 'leaves' ? 16 : 17).toFixed(2)}s`)
      particle.style.setProperty('--fall-delay', `-${random(0, 17).toFixed(2)}s`)
      particle.style.setProperty('--fall-drift', `${random(-76, 76).toFixed(0)}px`)
      particle.style.setProperty('--fall-spin', `${random(-360, 360).toFixed(0)}deg`)
      particle.style.setProperty('--fall-sway', `${random(1.8, 4.8).toFixed(2)}s`)
      layer.appendChild(particle)
    }
    card.prepend(layer)
  }

  function syncProductLeaves() {
    // Only the selected product card receives leaves. Keep the particle budget low
    // so switching cards never runs several heavy leaf layers at the same time.
    document.querySelectorAll(PRODUCT_CARD_SELECTOR).forEach(card => {
      if (card.classList.contains('selected')) {
        addLayer(card, 'leaves', 16)
      } else {
        card.querySelector('.aerifvx-atmosphere--leaves')?.remove()
      }
    })
  }

  function decorate() {
    syncProductLeaves()
    // Keep the existing banknote atmosphere on the order configuration panel.
    document.querySelectorAll(CHECKOUT_SELECTOR).forEach(card => addLayer(card, 'notes', 66))
  }

  decorate()

  function ensureStoreCosmos() {
    const section = document.querySelector('.store-cosmos-section')
    if (!section || section.querySelector('.store-cosmos')) return
    const layer = document.createElement('div')
    layer.className = 'store-cosmos'
    layer.setAttribute('aria-hidden', 'true')

    for (let index = 0; index < 72; index += 1) {
      const star = document.createElement('i')
      star.className = 'store-cosmos-star'
      star.style.setProperty('--star-x', random(1, 99).toFixed(2) + '%')
      star.style.setProperty('--star-y', random(1, 99).toFixed(2) + '%')
      star.style.setProperty('--star-size', random(1, 2.8).toFixed(2) + 'px')
      star.style.setProperty('--star-opacity', random(.25, .85).toFixed(2))
      star.style.setProperty('--twinkle-duration', random(2.8, 7.5).toFixed(2) + 's')
      star.style.setProperty('--twinkle-delay', random(-7, 0).toFixed(2) + 's')
      layer.appendChild(star)
    }

    // Long idle intervals keep the shooting stars occasional rather than continuous.
    for (let index = 0; index < 3; index += 1) {
      const meteor = document.createElement('i')
      meteor.className = 'store-cosmos-meteor'
      meteor.style.setProperty('--meteor-top', random(4, 48).toFixed(2) + '%')
      meteor.style.setProperty('--meteor-left', random(48, 96).toFixed(2) + '%')
      meteor.style.setProperty('--meteor-duration', random(17, 29).toFixed(2) + 's')
      meteor.style.setProperty('--meteor-delay', random(-24, 0).toFixed(2) + 's')
      meteor.style.setProperty('--meteor-length', random(72, 138).toFixed(0) + 'px')
      layer.appendChild(meteor)
    }
    section.prepend(layer)
  }

  ensureStoreCosmos()
  let syncQueued = false
  const observer = new MutationObserver(() => {
    if (syncQueued) return
    syncQueued = true
    requestAnimationFrame(() => {
      syncQueued = false
      syncProductLeaves()
    })
  })
  observer.observe(document.querySelector('.store-grid') || document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class']
  })
}
