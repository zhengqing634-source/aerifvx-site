import { test, expect } from '@playwright/test'

const id = n => '00000000-0000-4000-9000-' + String(n).padStart(12, '0')
const order = (n, status, product = 'day') => ({
  id: id(n), product_id: product, amount_cents: n * 100, payment_status: 'pending',
  payment_review_status: status, selected_game: '商品' + n,
  payment_reference: status === 'pending' ? 'pay' + n : null
})

async function dashboard(page) {
  test.setTimeout(60000)
  const requests = []
  const dialogs = []
  const orders = [order(1, 'not_submitted'), order(2, 'pending'), order(3, 'pending', 'zzz_season'), order(4, 'pending')]
  const licenses = [5, 6, 7].map(n => ({
    id: id(n), order_id: id(n + 10), status: n === 7 ? 'revoked' : 'active',
    game: '授权' + n, starts_at: '2023-01-01', expires_at: '2099-01-01'
  }))
  // Deliberately return stale events even after successful writes.
  const events = ['open', 'open', 'open', 'acknowledged', 'resolved'].map((review_status, i) => ({
    id: id(20 + i), review_status, fingerprint_hash: '0123456789abcdef0123456789abcdef',
    occurred_at: '2026-01-01', endpoint_category: 'case' + i, request_count: 7, threshold: 6
  }))
  await page.addInitScript(() => {
    localStorage.setItem('aerifvx_store_session', JSON.stringify({ access_token: 'isolated-fixture' }))
  })
  page.on('dialog', async dialog => {
    dialogs.push(dialog.message())
    await dialog.accept(dialog.type() === 'prompt' ? '测试封禁原因' : undefined)
  })
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, route => {
    const req = route.request()
    if (!req.url().endsWith('/store-admin')) return route.abort()
    const body = req.postDataJSON()
    requests.push(body)
    const ok = json => route.fulfill({ json })
    switch (body.action) {
      case 'get_security_overview': return ok({ security: { endpoint_events: events, alert_level: 'normal' } })
      case 'list_pending': return ok(body.offset ? { orders: orders.slice(2) } : { orders: orders.slice(0, 2), has_more: true })
      case 'list_licenses': return ok({ licenses })
      case 'archive_all_pending_orders': return ok({ archived_ids: [id(1)], archived_count: 1 })
      case 'process_admin_batch':
        return ok({ processed_ids: body.items.map(item => item.id).filter(x => x !== id(4)) })
      default: return ok({})
    }
  })
  await page.goto('/#/game-store-admin', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('button', { name: '刷新订单' })).toBeEnabled({ timeout: 12000 })
  await expect(page.getByRole('button', { name: '一键处理（3）' })).toBeEnabled()
  return { requests, dialogs }
}

test('handled endpoints stay dismissed across stale refreshes and polling never shifts the workspace', async ({ page }) => {
  const { requests } = await dashboard(page)
  const workspace = page.locator('.developer-admin-workspace')
  const position = () => workspace.evaluate(grid => grid.getBoundingClientRect().top + scrollY)
  await expect(workspace.locator('xpath=ancestor::*[contains(@class, "page-enter")]')).toHaveCount(0)
  const before = await position()
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(() => requests.filter(r => r.action === 'get_security_overview').length).toBeGreaterThan(1)
  expect(await position()).toBe(before)
  for (const theme of [false, true]) {
    const styles = await workspace.evaluate((grid, light) => {
      document.body.classList.toggle('light', light)
      const page = grid.closest('.developer-admin-legacy')
      const card = grid.querySelector('article')
      return [getComputedStyle(page).animationName, getComputedStyle(page, '::after').position,
        getComputedStyle(card).animationName, getComputedStyle(card, '::after').content]
    }, theme)
    expect(styles).toEqual(['none', 'fixed', 'none', 'none'])
  }
  const button = name => page.getByRole('button', { name, exact: true })
  await expect(button('确认处理')).toHaveCount(3)
  await button('确认处理').first().click()
  await expect(button('确认处理')).toHaveCount(2)
  await button('标记已解决').first().click()
  await expect(button('确认处理')).toHaveCount(1)
  await button('一键处理（1）').click()
  await expect(page.getByText('暂无待处理的限流事件。')).toBeVisible()
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(button('确认处理')).toHaveCount(0)
  expect(requests.filter(r => r.action === 'set_security_event_review').map(r => r.status)).toEqual(['acknowledged', 'resolved'])
  expect(requests.find(r => r.operation === 'acknowledge').items).toEqual([{ id: id(22) }])
})

test('archive removes exact cards without a reload and approvals use the confirmed snapshot across pages', async ({ page }) => {
  const { requests, dialogs } = await dashboard(page)
  await page.locator('summary').filter({ hasText: '订单详情' }).first().click()
  await page.getByRole('button', { name: '归档未提交审核订单' }).click()
  await expect(page.getByText('待核验订单 · 3 条')).toBeVisible()
  await expect(page.getByText('订单：' + id(1), { exact: true })).toHaveCount(0)
  expect(requests.find(r => r.action === 'archive_all_pending_orders').order_ids).toEqual([id(1)])
  expect(requests.filter(r => r.action === 'list_pending')).toHaveLength(2)
  await expect(page.getByText('一键全部审核通过（2）')).toBeEnabled()
  await page.locator('.developer-admin-workspace input[type=date]').fill('2099-01-01')
  await page.getByRole('button', { name: '一键全部审核通过（3）' }).click()
  await expect(page.getByText('待核验订单 · 1 条')).toBeVisible()
  await expect(page.getByText('订单：' + id(4), { exact: true })).toBeVisible()
  expect(dialogs.at(-1)).toContain('¥9.00')
  const approved = requests.find(r => r.operation === 'approve').items
  expect(approved.map(item => item.id)).toEqual([2, 3, 4].map(id))
  expect(approved[1].expires_at).toContain('2099-01-01')
  expect(approved[0].payment_reference).toBe('pay2')
})

test('license revocation targets only selected valid IDs, with a reason', async ({ page }) => {
  const { requests } = await dashboard(page)
  await page.locator('summary').filter({ hasText: '已发放授权' }).click()
  const checkboxes = page.getByRole('checkbox', { name: '选择此卡密' })
  await expect(checkboxes).toHaveCount(2)
  await page.getByRole('checkbox', { name: '全选有效卡密' }).check()
  await checkboxes.last().uncheck()
  await page.getByRole('button', { name: '一键封禁卡密（1）' }).click()
  await expect(checkboxes).toHaveCount(1)
  const batch = requests.find(r => r.operation === 'revoke')
  expect(batch.items).toEqual([{ id: id(5) }])
  expect(batch.reason).toBe('测试封禁原因')
  await expect(page.getByText('授权5 · 已封禁')).toBeVisible()
})
