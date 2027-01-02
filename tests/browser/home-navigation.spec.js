import { test, expect } from '@playwright/test'

test.use({ reducedMotion: 'reduce', serviceWorkers: 'block' })

test.beforeEach(async ({ page }) => {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => {
    if (route.request().url().endsWith('/merchant-portal')) {
      return route.fulfill({ json: {
        merchant: { id: 'm1', store_name: '测试店铺', status: 'approved', server_enabled: true },
        products: []
      } })
    }
    return route.abort()
  })
})

async function expectCompanyHome(page) {
  await expect(page).toHaveURL(/#\/home$/)
  await expect(page.locator('.hero h1')).toContainText('数字生态')
  await expect(page.locator('.arx-consent-panel, .store-v2-grid')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => document.body.style.overflow)).not.toBe('hidden')
}

test('declining shop terms exits to the company homepage without accepting them', async ({ page }) => {
  for (const path of ['/', '/#/merchant/example', '/#/game-store-downloads', '/#/merchant/example/downloads']) {
    await page.goto(path)
    if (path === '/') await expect(page).toHaveURL(/#\/game-store$/)
    const dialog = page.getByRole('dialog', { name: '欢迎使用 AeRifvX 商城' })
    await dialog.getByRole('button', { name: '拒绝并退出' }).click()
    await page.getByRole('link', { name: '返回 AeRifvX 官网首页' }).click()
    await expectCompanyHome(page)
    expect(await page.evaluate(() => sessionStorage.getItem('aerifvx_store_consent_guest_v1'))).toBeNull()
    await page.goBack()
    await expect(dialog).toBeVisible()
  }
})

test('the store footer opens the company homepage and survives refresh', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '我已阅读并同意，继续使用' }).click()
  await expect(page.getByRole('link', { name: '店铺首页', exact: true })).toHaveAttribute('href', '#/game-store')
  await page.getByRole('link', { name: /返回 AeRifvX 官网/ }).click()
  await expectCompanyHome(page)
  await page.reload()
  await expectCompanyHome(page)
})

test('corporate breadcrumbs, footer links and the missing page lead home', async ({ page }) => {
  await page.goto('/#/about')
  await expect(page.locator('.footer .brand')).toHaveAttribute('href', '#/home')
  await expect(page.locator('.footer').getByRole('link', { name: '首页', exact: true })).toHaveAttribute('href', '#/home')
  await page.locator('.crumbs').getByRole('link', { name: 'HOME' }).click()
  await expectCompanyHome(page)
  await page.goto('/#/404')
  await page.getByRole('link', { name: /返回首页/ }).click()
  await expectCompanyHome(page)
})
