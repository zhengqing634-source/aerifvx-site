import fs from 'node:fs'
import assert from 'node:assert/strict'

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
const gameStore = read('../src/pages/GameStore.jsx')
const merchantStore = read('../src/pages/MerchantStorefront.jsx')
const orderFunction = read('../supabase/functions/create-store-order/index.ts')
const merchantFunction = read('../supabase/functions/merchant-storefront/index.ts')
const merchantStore = read('../src/pages/MerchantStorefront.jsx')
const storeCss = read('../src/styles/store.css')
const adminPage = read('../src/pages/GameStoreAdmin.jsx')
const downloads = read('../src/pages/StoreDownloads.jsx')
const app = read('../src/App.jsx')
const orderFunction = read('../supabase/functions/create-store-order/index.ts')
const adminFunction = read('../supabase/functions/store-admin/index.ts')

const productIds = [...gameStore.matchAll(/\{ id: '([^']+)'/g)].map((match) => match[1])
assert.ok(productIds.length > 0, 'developer store should declare products')
const blockedProductIds = new Set(['yihuan_version_5'])
for (const id of productIds) {
  if (blockedProductIds.has(id)) continue
  assert.ok(orderFunction.includes(id + ': { amount:'), 'server order catalog missing product: ' + id)
}
for (const id of blockedProductIds) {
  assert.ok(gameStore.includes("product.id === '" + id + "'"), 'unsupported product must be blocked before order creation: ' + id)
  assert.ok(gameStore.includes("product.id === '" + id + "' ? '该商品暂不可下单'"), 'unsupported product must be visibly disabled: ' + id)
}
for (const id of ['zzz_season', 'genshin_season', 'yihuan_version', 'silvercity_version']) {
  assert.ok(adminPage.includes("'" + id + "'"), 'admin review UI missing variable-expiry product: ' + id)
  assert.ok(adminFunction.includes('"' + id + '"'), 'server review validation missing variable-expiry product: ' + id)
}
for (const route of ['/game-store', '/game-store-downloads', '/game-store-merchant', '/merchant-admin', '/merchant/:slug', '/game-store-admin']) {
  assert.ok(app.includes('path="' + route + '"'), 'missing route: ' + route)
}
assert.ok(!gameStore.includes("action: 'cancel_order'"), 'do not advertise server cancellation while backend is frozen')
assert.ok(storeCss.includes('storeV2PearlFlow 4.6s'), 'scanline must use the requested 4.6 second cycle')
assert.ok(storeCss.includes('storeLeafFall') && gameStore.includes('store-v2-leaf-field') && merchantStore.includes('merchant-public-leaf-field'), 'falling leaves missing from product cards')
assert.ok(storeCss.includes('storeMoneyFall') && gameStore.includes('store-v2-money-field') && merchantStore.includes('merchant-public-money-field'), 'falling banknotes missing from checkout panels')
assert.ok(storeCss.includes('storePaperPlaneLaunch') && storeCss.includes('storeCloseParticle') && gameStore.includes('store-v2-close-plane'), 'close-button paper plane / particle effect missing')
assert.ok(orderFunction.includes('body.action === "cancel_order"') && orderFunction.includes('.eq("payment_review_status", "not_submitted")'), 'developer cancellation must be guarded by server state')
assert.ok(merchantFunction.includes('action==="cancel_order"') && merchantFunction.includes('.eq("payment_review_status","not_submitted")'), 'merchant cancellation must be guarded by server state')
assert.ok(gameStore.includes('async function cancelOrder()') && gameStore.includes('onClick={cancelOrder}'), 'developer store cancel action missing')
assert.ok(merchantStore.includes('async function cancelOrder()') && merchantStore.includes('onClick={cancelOrder}'), 'merchant store cancel action missing')
console.log('AeRifvX project verification passed: routes, server catalog, expiry rules and unsupported-product guard.')
