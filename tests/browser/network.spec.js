import { test, expect } from '@playwright/test'

// Simulate the external provider locally. No credentials or real login requests.
test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => route.abort())
})

async function widget(page) {
  await page.route('https://challenges.cloudflare.com/turnstile/**', route =>
    route.fulfill({ contentType: 'application/javascript', body: `
      window.widgets = []
      window.turnstile = {
        render(element, options) { return window.widgets.push(options) - 1 },
        remove() {}
      }` }))
  await page.goto('/#/game-store-admin?private=discard-me')
  await page.waitForFunction(() => window.widgets?.length === 1)
}

test('unauthorized hostname offers an approved route only, never a substitute credential', async ({ page }) => {
  await widget(page)
  await page.evaluate(() => window.widgets[0]['error-callback']('110200'))
  const box = page.locator('.merchant-turnstile-wrap')
  await expect(box).toContainText('110200')
  await expect(box.locator('a')).toHaveAttribute('href', 'https://aerifvx-site.pages.dev/#/game-store-admin')
  await expect(box.locator('input,.is-verified')).toHaveCount(0)
  await expect(box).not.toContainText('自动重连')
})

test('frame failure retries, ignores late callbacks and reconnects after offline', async ({ page, context }) => {
  await widget(page)
  await page.evaluate(() => window.widgets[0]['error-callback'](200500))
  await expect(page.locator('.merchant-turnstile-wrap')).toContainText('自动重连')
  await page.waitForFunction(() => window.widgets.length === 2)
  await page.evaluate(() => window.widgets[0].callback('stale'))
  await expect(page.locator('.is-verified')).toHaveCount(0)
  await context.setOffline(true)
  await expect(page.locator('.merchant-turnstile-wrap')).toContainText('网络已断开')
  await context.setOffline(false)
  await page.waitForFunction(() => window.widgets.length === 3)
  await page.evaluate(() => window.widgets[2].callback('fresh'))
  await expect(page.locator('.merchant-turnstile-wrap .is-verified')).toBeVisible()
})

test('failed script is replaced and repeated failures stop after two retries', async ({ page }) => {
  let requests = 0
  await page.route('https://challenges.cloudflare.com/turnstile/**', route => {
    requests++
    return route.abort()
  })
  await page.goto('/#/merchant-admin')
  await expect(page.locator('.merchant-turnstile-wrap a')).toBeVisible({ timeout: 14000 })
  expect(requests).toBe(3)
  await expect(page.locator('script[data-aerifvx-turnstile]')).toHaveCount(1)
})

test('online event recovers a failed storefront and concurrent events share the read', async ({ page }) => {
  let attempts = 0
  await page.route('**/functions/v1/merchant-portal', route => {
    if (++attempts === 1) return route.abort()
    return route.fulfill({ json: { merchant: { store_name: 'Restored' }, products: [] } })
  })
  await page.goto('/#/merchant/demo')
  await expect(page.locator('.store-v2-error')).toBeVisible()
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'))
    window.dispatchEvent(new Event('focus'))
  })
  await expect(page.locator('main h1')).toContainText('Restored')
  expect(attempts).toBe(2)
})

test('slow response from previous merchant cannot replace current store', async ({ page }) => {
  let release
  const gate = new Promise(resolve => { release = resolve })
  let started = false
  await page.route('**/functions/v1/merchant-portal', async route => {
    const { slug } = route.request().postDataJSON()
    if (slug === 'one') { started = true; await gate }
    await route.fulfill({ json: { merchant: { store_name: 'Shop ' + slug }, products: [] } })
  })
  await page.goto('/#/merchant/one')
  await expect.poll(() => started).toBe(true)
  await page.evaluate(() => { location.hash = '#/merchant/two' })
  await expect(page.locator('main h1')).toContainText('Shop two')
  const finished = page.waitForResponse(r => r.url().endsWith('/merchant-portal'))
  release()
  await (await finished).finished()
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  await expect(page.locator('main h1')).toContainText('Shop two')
})

test('offline navigation preserves public shop route only and reconnects', async ({ page, context }) => {
  await page.goto('/#/merchant/demo?private=discard-me')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) await new Promise(resolve => navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}))
  })
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('[data-reconnect]')).toBeVisible()
  await expect(page.getByText('备用服务器')).toHaveAttribute('href','https://zhengqing634-source.github.io/aerifvx-site/#/merchant/demo')
  await context.setOffline(false)
  await page.locator('[data-reconnect]').click()
  await expect(page.locator('#root')).toBeVisible()
  await expect(page).toHaveURL(/#\/merchant\/demo\?private=discard-me$/)
})

test('blocked startup bundle keeps live elapsed time without timeout state or forced reconnect button', async ({page}) => {
  await page.route('**/assets/index-*.js', route => route.abort())
  await page.goto('/#access_token=discard-me')
  await expect(page.locator('[data-store-entry]')).toHaveCount(3)
  await expect(page.locator('[data-reconnect]')).toBeHidden()
  const elapsed = page.locator('[data-connect-elapsed]')
  await expect(elapsed).toContainText('连接耗时：1 秒')
  await page.waitForTimeout(5200)
  await expect(elapsed).toContainText('连接耗时：6 秒')
  await expect(page.getByRole('status')).toHaveText('正在连接')
  await expect(page.locator('[data-reconnect]')).toBeHidden()
  await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href','https://aerifvx-site.pages.dev/')
  await expect(page.getByText('主站访问')).toHaveAttribute('href','https://aerifvx-site.pages.dev/')
  await expect(page.getByText('备用线路')).toHaveAttribute('rel','noreferrer noopener')
})

test.describe('startup without a previously installed worker', () => {
  test.use({ serviceWorkers: 'block' })
test('full screen connection artwork lasts until the first shop route renders', async ({page}) => {
  let release
  const gate = new Promise(resolve => { release = resolve })
  await page.route('**/assets/index-*.js',async route => {
    await gate
    await route.continue()
  })
  await page.goto('/',{waitUntil:'commit'})
  const screen = page.locator('#ax-dawn')
  try {
    await expect(screen).toBeVisible()
    await expect(screen.getByRole('status')).toHaveText('正在连接')
    await expect(screen.getByText('备用服务器访问')).toHaveAttribute('href','https://zhengqing634-source.github.io/aerifvx-site/')
    await expect(screen.locator('.ax-track i')).toHaveCount(2)
    expect(await screen.evaluate(el=>el.clientHeight===innerHeight && el.scrollWidth===innerWidth)).toBe(true)
    expect(await screen.locator('.ax-track i').first().evaluate(el=>getComputedStyle(el).animationName)).toBe('ax-progress')
    await page.emulateMedia({reducedMotion:'reduce'})
    await expect(screen.locator('.ax-track i').first()).toHaveCSS('animation-name','none')
  } finally { release() }
  await expect(screen).toHaveCount(0)
  await expect(page.locator('h1').first()).toBeVisible()
})
})


test('offline recovery shows the signal-wave and six-dot loader, then stops after eight 12-second retries', async ({ page }) => {
  await page.clock.install()
  await page.route(url => { const path = new URL(url).pathname; return path === '/' || path.endsWith('/aerifvx-site/') }, route => route.abort())
  await page.goto('/offline.html')
  await expect(page.locator('[data-offline-retry]')).toBeVisible()
  await expect(page.locator('.loader i')).toHaveCount(6)
  await expect(page.locator('.signal .wave')).toHaveCount(3)
  await expect(page.locator('[data-retry-count]')).toContainText('0 / 8')
  for (let i = 1; i <= 8; i++) {
    await page.clock.fastForward(12000)
    await expect(page.locator('[data-retry-count]')).toContainText(`${i} / 8`)
  }
  await expect(page.getByRole('status')).toHaveText('自动重连已完成')
  await expect(page.locator('[data-retry-note]')).toContainText('备用服务器入口')
  await page.clock.fastForward(36000)
  await expect(page.locator('[data-retry-count]')).toContainText('8 / 8')
  await page.locator('[data-reconnect]').click()
  await expect(page.locator('[data-retry-count]')).toContainText('1 / 8')
  await expect(page.locator('[data-reconnect]')).toHaveText('立即重新连接')
  await expect(page.locator('[data-retry-note]')).not.toContainText('备用服务器入口')
})

test('real reachability probe detects internet failure while navigator.onLine remains true', async ({ page }) => {
  let calls = 0
  await page.route(url => new URL(url).searchParams.has('_ax_health'), route => { calls += 1; return route.abort() })
  await page.goto('/#/game-store')
  await expect(page.locator('.offline-overlay.show')).toBeVisible()
  await expect(page.locator('.offline-dots i')).toHaveCount(6)
  await expect(page.locator('.offline-retry-count')).toContainText('0 / 8')
  expect(await page.evaluate(() => navigator.onLine)).toBe(true)
  expect(calls).toBeGreaterThan(0)
})

test('real reachability recovery closes the offline overlay without reloading the page', async ({ page }) => {
  let online = false
  await page.route(url => new URL(url).searchParams.has('_ax_health'), route => online ? route.fulfill({ status: 200, body: '' }) : route.abort())
  await page.goto('/#/game-store')
  await expect(page.locator('.offline-overlay.show')).toBeVisible()
  online = true
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.locator('.offline-overlay.show')).toHaveCount(0)
  await expect(page.locator('.net-restore-toast.show')).toBeVisible()
})

test('offline recovery overlay is mounted on isolated storefront routes', async ({ page }) => {
  await page.route(url => new URL(url).searchParams.has('_ax_health'), route => route.abort())
  await page.goto('/#/game-store')
  await expect(page.locator('.offline-overlay.show')).toBeVisible()
  await expect(page.locator('.offline-dots i')).toHaveCount(6)
  await expect(page.locator('.offline-retry-count')).toContainText('0 / 8')
})

test('an online event alone cannot announce recovery or consume a timed retry', async ({ page }) => {
  let calls = 0
  await page.route(url => url.searchParams.has('_ax_health'), route => {
    calls++
    return route.abort()
  })
  await page.goto('/#/game-store')
  const count = page.locator('.offline-retry-count')
  await expect(count).toContainText('0 / 8')
  await expect(page.locator('.offline-overlay.show')).toBeVisible()
  const before = calls
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'))
    window.dispatchEvent(new Event('online'))
  })
  await expect.poll(() => calls).toBeGreaterThan(before)
  await expect(count).toContainText('0 / 8')
  expect(calls).toBe(before + 1)
  await expect(page.locator('.net-restore-toast.show')).toHaveCount(0)
  await expect(page.getByText('网络已连接，可刷新订单确认最新状态。')).toHaveCount(0)
})

test('late order lookup cannot restore credentials cleared in a second tab', async ({page, context}) => {
  const key = 'aerifvx_guest_store_order'
  const order = { id: 'mock-only', guest_token: 'fixture', payment_review_status: 'pending', payment_status: 'pending' }
  const other = await context.newPage()
  await other.goto('/loading.html')
  await other.evaluate(([key, order]) => localStorage.setItem(key, JSON.stringify(order)), [key, order])
  let release
  const held = new Promise(resolve => { release = resolve })
  let lookups = 0
  await page.route('**/functions/v1/create-store-order', async route => {
    const headers = { 'access-control-allow-origin': '*' }
    if (route.request().postDataJSON()?.action !== 'lookup') return route.abort()
    lookups++
    await held
    await route.fulfill({headers, json: {order}})
  })
  await page.goto('/#/game-store')
  await expect(page.locator('.store-v2-order-card')).toBeAttached()
  await page.evaluate(() => {
    window.dispatchEvent(new Event('online'))
    window.dispatchEvent(new Event('online'))
  })
  await expect.poll(() => lookups).toBe(1)
  await other.evaluate(key => localStorage.removeItem(key), key)
  await expect(page.locator('.store-v2-order-card')).toHaveCount(0)
  const received = page.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/create-store-order'))
  release()
  await (await received).finished()
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  expect(await page.evaluate(key => localStorage.getItem(key), key)).toBeNull()
  expect(lookups).toBe(1)
})
