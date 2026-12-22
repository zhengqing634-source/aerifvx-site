import fs from 'node:fs'
import assert from 'node:assert/strict'

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
const gameStore = read('../src/pages/GameStore.jsx')
const merchantStore = read('../src/pages/MerchantStorefront.jsx')
const adminPage = read('../src/pages/GameStoreAdmin.jsx')
const downloads = read('../src/pages/StoreDownloads.jsx')
const app = read('../src/App.jsx')
const orderFunction = read('../supabase/functions/create-store-order/index.ts')
const merchantFunction = read('../supabase/functions/merchant-storefront/index.ts')
const adminFunction = read('../supabase/functions/store-admin/index.ts')

const productIds = [...gameStore.matchAll(/\{ id: '([^']+)'/g)].map((match) => match[1])
assert.ok(productIds.length > 0, 'developer store should declare products')
for (const id of productIds) {
  assert.ok(orderFunction.includes(id + ': { amount:'), 'server order catalog missing product: ' + id)
}
for (const id of ['zzz_season', 'genshin_season', 'yihuan_version', 'yihuan_version_5', 'silvercity_version']) {
  assert.ok(adminPage.includes("'" + id + "'"), 'admin review UI missing variable-expiry product: ' + id)
  assert.ok(adminFunction.includes('"' + id + '"'), 'server review validation missing variable-expiry product: ' + id)
}
for (const route of ['/game-store', '/game-store-downloads', '/game-store-merchant', '/merchant-admin', '/merchant/:slug', '/game-store-admin']) {
  assert.ok(app.includes('path="' + route + '"'), 'missing route: ' + route)
}
assert.ok(gameStore.includes("action: 'cancel_order'"), 'developer storefront cancellation action missing')
assert.ok(merchantStore.includes("action:'cancel_order'"), 'merchant storefront cancellation action missing')
assert.ok(orderFunction.includes('body.action === "cancel_order"'), 'developer cancellation endpoint missing')
assert.ok(merchantFunction.includes('action==="cancel_order"'), 'merchant cancellation endpoint missing')
assert.ok(gameStore.includes('订单已取消') && merchantStore.includes('订单已取消') && downloads.includes('订单已取消'), 'cancelled order UI missing')
console.log('AeRifvX project verification passed: routes, server catalog, expiry rules and order cancellation.')
