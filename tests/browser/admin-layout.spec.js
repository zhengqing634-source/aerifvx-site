import { test, expect } from '@playwright/test'

test('review panels fill the viewport, stay grouped and repack when toggled', async ({ page, isMobile }) => {
  // Render an isolated empty dashboard. No login or admin API calls leave this test.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort())
  await page.addInitScript(() => {
    localStorage.setItem('aerifvx_store_session', JSON.stringify({ access_token: 'layout-fixture' }))
  })
  await page.goto('/#/game-store-admin', { waitUntil: 'domcontentloaded' })
  const workspace = page.locator('.developer-admin-workspace')
  await expect(workspace).toBeVisible()
  await expect(workspace.getByText('商家服务器维护费审核').locator('..')).toContainText('暂无待审核维护费申请')
  const check = async columns => {
    const metrics = await workspace.evaluate(async grid => {
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
      const cards = [...grid.children].map(card => card.getBoundingClientRect())
      const starts = new Map()
      const gaps = []
      for (const card of cards) {
        if (starts.has(card.x)) gaps.push(card.top - starts.get(card.x))
        starts.set(card.x, card.bottom)
      }
      const box = grid.getBoundingClientRect()
      return {
        count: starts.size, overflow: document.documentElement.scrollWidth - innerWidth,
        center: Math.abs(box.left - (document.documentElement.clientWidth - box.right)),
        filled: box.width / document.documentElement.clientWidth,
        minGap: Math.min(...gaps), maxGap: Math.max(...gaps),
        spread: Math.max(...starts.values()) - Math.min(...starts.values())
      }
    })
    expect(metrics.count).toBe(columns)
    expect(metrics.overflow).toBeLessThanOrEqual(1)
    expect(metrics.center).toBeLessThan(2)
    expect(metrics.filled).toBeGreaterThan(.84)
    expect(metrics.minGap).toBeGreaterThan(8)
    expect(metrics.maxGap).toBeLessThan(26)
    return metrics
  }
  // A phone keeps the same 980px desktop canvas across orientation changes.
  // A narrow desktop window can still exercise the compact fallback.
  const cases = isMobile ? [[390, 2], [844, 2], [980, 2]] : [[390, 1], [980, 2], [1440, 3]]
  for (const [width, columns] of cases) {
    await page.setViewportSize({ width, height: 850 })
    if (isMobile) expect(await page.evaluate(() => document.documentElement.clientWidth)).toBe(980)
    const metrics = await check(columns)
    expect(metrics.spread).toBeLessThan(340)
    await workspace.evaluate(grid => {
      grid.querySelector('details').open = false
      grid.querySelectorAll('details')[1].open = true
    })
    await check(columns)
    await workspace.evaluate(grid => {
      grid.querySelector('details').open = true
      grid.querySelectorAll('details')[1].open = false
      document.body.classList.toggle('light')
    })
  }
})
