import { test, expect } from '@playwright/test'

const publicRoutes = [
  '/', '/crypto', '/shop', '/game-store', '/web4', '/services',
  '/about', '/team', '/news', '/contact', '/search', '/privacy',
  '/buyer-account?mode=login'
]

test('public routes render without an uncaught application error', async ({ page }) => {
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  // Third-party endpoints are not required for a route shell smoke test.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort())
  for (const route of publicRoutes) {
    await page.goto('/#' + route, { waitUntil: 'domcontentloaded' })
    await expect(page.locator('#root').locator(':scope > *').first()).toBeVisible()
    await expect(page.locator('#root')).not.toBeEmpty()
    await expect.poll(() => page.locator('link[rel="stylesheet"]').count()).toBeGreaterThan(0)
    await expect(page.locator('link[rel="preload"][as="style"]')).toHaveCount(0)
  }
  expect(pageErrors).toEqual([])
})

test('PWA manifest and service worker are available and do not cache API paths', async ({ page, browserName }) => {
  await page.goto('/')
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /manifest\.webmanifest/)
  const manifestResponse = await page.request.get('/manifest.webmanifest')
  expect(manifestResponse.ok()).toBeTruthy()
  const manifest = await manifestResponse.json()
  expect(manifest.name).toContain('AeRifvX')
  expect(manifest.display).toBe('standalone')
  const iconResponse = await page.request.get('/aerifvx-icon.svg')
  expect(iconResponse.ok()).toBeTruthy()

  const swResponse = await page.request.get('/sw.js')
  expect(swResponse.ok()).toBeTruthy()
  const swSource = await swResponse.text()
  expect(swSource).toContain('Never cache API/auth/payment/order/license/download/OTA responses')
  expect(swSource).toContain('request.mode === \'navigate\'')
})

test('mobile viewport does not introduce horizontal page overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/#/game-store', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('#root').locator(':scope > *').first()).toBeVisible()
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    page: document.documentElement.scrollWidth
  }))
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport + 1)
})

test('immutable cache headers apply only to emitted files, never a fallback document', async () => {
  const {readFile, readdir} = await import('node:fs/promises')
  const headers = await readFile('dist/_headers', 'utf8')
  const assets = new Set(await readdir('dist/assets'))
  const paths = headers.split('\n').filter(line => line.startsWith('/'))
  expect(paths).not.toContain('/assets/*')
  expect(paths.length).toBeLessThanOrEqual(100)
  const cached = [...headers.matchAll(/^\/(assets\/[^\n]+)\n  Cache-Control: .*immutable$/gm)].map(match => match[1])
  expect(cached.length).toBeGreaterThan(0)
  for (const file of cached) expect(assets.has(file.slice('assets/'.length))).toBe(true)
  const html = await readFile('dist/index.html','utf8')
  for (const match of html.matchAll(/assets\/[\w-]+\.(?:css|js)/g)) expect(cached).toContain(match[0])
})
