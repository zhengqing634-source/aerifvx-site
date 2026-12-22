import fs from 'node:fs'
import assert from 'node:assert/strict'

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
const gameStore = read('../src/pages/GameStore.jsx')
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
}
for (const id of ['zzz_season', 'genshin_season', 'yihuan_version', 'silvercity_version']) {
  assert.ok(adminPage.includes("'" + id + "'"), 'admin review UI missing variable-expiry product: ' + id)
  assert.ok(adminFunction.includes('"' + id + '"'), 'server review validation missing variable-expiry product: ' + id)
}
for (const route of ['/game-store', '/game-store-downloads', '/game-store-merchant', '/merchant-admin', '/merchant/:slug', '/game-store-admin']) {
  assert.ok(app.includes('path="' + route + '"'), 'missing route: ' + route)
}
assert.ok(!gameStore.includes("action: 'cancel_order'"), 'do not advertise server cancellation while backend is frozen')
console.log('AeRifvX project verification passed: routes, server catalog, expiry rules and unsupported-product guard.')
