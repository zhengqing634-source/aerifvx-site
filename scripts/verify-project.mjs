import fs from 'node:fs'
import assert from 'node:assert/strict'

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
const gameStore = read('../src/pages/GameStore.jsx')
const merchantStore = read('../src/pages/MerchantStorefront.jsx')
const orderFunction = read('../supabase/functions/create-store-order/index.ts')
const merchantFunction = read('../supabase/functions/merchant-storefront/index.ts')
const storeCss = read('../src/styles/store.css')
const motionCss = read('../src/styles/motion.css')
const adminPage = read('../src/pages/GameStoreAdmin.jsx')
const merchantPortal = read('../src/pages/MerchantPortal.jsx')
const downloads = read('../src/pages/StoreDownloads.jsx')
const app = read('../src/App.jsx')
const adminFunction = read('../supabase/functions/store-admin/index.ts')
const merchantPortalFunction = read('../supabase/functions/merchant-portal/index.ts')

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
for (const route of ['/game-store', '/game-store-downloads', '/game-store-merchant', '/merchant-admin', '/merchant/:slug', '/merchant/:slug/downloads', '/game-store-admin']) {
  assert.ok(app.includes('path="' + route + '"'), 'missing route: ' + route)
}
assert.ok(orderFunction.includes('body.action === "cancel_order"') && orderFunction.includes('.eq("payment_review_status", "not_submitted")'), 'developer cancellation must be guarded by server state')
assert.ok(merchantFunction.includes('action==="cancel_order"') && merchantFunction.includes('.eq("payment_review_status","not_submitted")'), 'merchant cancellation must be guarded by server state')
assert.ok(orderFunction.includes('if (!updated) return json({ error: "订单状态已变化，请刷新后重试。" }, 409)'), 'developer payment submission must be race-safe with cancellation')
assert.ok(merchantFunction.includes('if(!updated)return json({error:"订单状态已变化，请刷新后重试。"},409)'), 'merchant payment submission must be race-safe with cancellation')
assert.ok(gameStore.includes('async function cancelOrder()') && gameStore.includes('onClick={cancelOrder}'), 'developer store cancel action missing')
assert.ok(merchantStore.includes('async function cancelOrder()') && merchantStore.includes('onClick={cancelOrder}'), 'merchant store cancel action missing')
assert.ok(merchantStore.includes("href={'#/merchant/'+encodeURIComponent(slug)+'/downloads'}"), 'merchant storefront buyer download entry missing')
assert.ok(merchantStore.includes("window.location.hash='#/merchant/'+encodeURIComponent(slug)+'/downloads'"), 'approved merchant order must navigate to its own download center')
assert.ok(downloads.includes("'aerifvx_merchant_order_' + slug") && downloads.includes('localStorage.getItem(merchantOrderKey)'), 'merchant downloads must use the store-scoped order credential')
assert.ok(downloads.includes("['delivered', 'merchant_managed'].includes(order?.delivery_status)"), 'merchant downloads must wait for a completed delivery state')
assert.ok(gameStore.includes("currentOrder.payment_status === 'cancelled'"), 'developer store cancelled status UI missing')
assert.ok(merchantStore.includes("order.payment_status==='cancelled'"), 'merchant store cancelled status UI missing')
assert.ok(storeCss.includes('storeV2PearlFlow 4.6s'), 'scanline must use the requested 4.6 second cycle')
assert.ok(gameStore.includes('store-v2-idle-leaves') && gameStore.includes('store-v2-card-effects') && gameStore.includes('cardEffect'), 'developer product cards must render randomized visible effects')
assert.ok(storeCss.includes('storeMoneyFall') && gameStore.includes('store-v2-money-field') && merchantStore.includes('merchant-public-money-field'), 'falling banknotes missing from checkout panels')
assert.ok(storeCss.includes('storePaperPlaneLaunch') && storeCss.includes('storeCloseParticle') && gameStore.includes('store-v2-close-plane'), 'close-button paper plane / particle effect missing')
assert.ok(gameStore.includes("const effects = ['leaves', 'cash', 'meteor', 'aurora']") && gameStore.includes('store-v2-card-effects'), 'developer product card effect selector must rotate through all four effects')
assert.ok(gameStore.includes('store-v2-ribbon-canvas'), 'developer storefront ribbon canvas hook missing')
assert.ok(motionCss.includes('.store-v2 > .store-v2-ribbon-canvas') && motionCss.includes('display:block;') && motionCss.includes('height:100%;'), 'ribbons must be distributed across the full store background')
assert.equal((gameStore.match(/className="ribbon-pair ribbon-[a-f]"/g) || []).length, 6, 'developer storefront must render exactly six reduced ribbon groups')
assert.equal((gameStore.match(/<animateTransform attributeName="transform" type="translate"[^>]*repeatCount="indefinite"/g) || []).length, 6, 'all six ribbons must have native continuous SVG drift animation')
assert.equal((gameStore.match(/className="ribbon ribbon-[a-f]"/g) || []).length, 6, 'each ribbon group must contain one ribbon path')
assert.ok(gameStore.includes('fill="none"') && ['7','9','11','15','18','22'].every(width => gameStore.includes('strokeWidth="'+width+'"')), 'six ribbons must have irregular individual widths and remain unfilled')
assert.ok(!motionCss.includes('background:#f0f5ff!important'), 'ribbon safety patch must not override store background')
assert.ok(adminPage.includes("import StoreThemeToggle from '../components/StoreThemeToggle'") && adminPage.split('<StoreThemeToggle />').length - 1 >= 2, 'developer and merchant review surfaces must both expose a theme toggle')
assert.ok(merchantPortal.includes("import StoreThemeToggle from '../components/StoreThemeToggle'") && merchantPortal.includes('<div className="merchant-theme-bar"><StoreThemeToggle /></div>'), 'merchant onboarding/workspace must expose a theme toggle')
assert.ok(storeCss.includes('storePriceAmbientGlow 5.8s ease-in-out infinite!important') && storeCss.includes('@keyframes storePriceAmbientGlow'), 'developer price cards must retain the soft ambient glow effect')
assert.ok(storeCss.includes('.merchant-public-product:before,\n.merchant-public-checkout:before') && storeCss.includes('content:none!important;'), 'legacy scan-line must be removed from merchant storefront and checkout cards')

assert.ok(adminPage.includes("action: 'list_order_history'") && adminPage.includes("action: 'archive_order'") && adminPage.includes("action: 'merchant_archive_order'"), 'developer and merchant order history archive actions missing')
assert.ok(adminPage.includes('className="admin-order-accordion"') && adminPage.includes('删除历史记录'), 'order review and history accordion UI missing')
assert.ok(adminFunction.includes('body.action === "list_order_history"') && adminFunction.includes('body.action === "archive_order"') && adminFunction.includes('archived_at'), 'developer order archive API missing')
assert.ok(merchantPortalFunction.includes('action === "merchant_archive_order"') && merchantPortalFunction.includes('eq("merchant_id", merchant.id)'), 'merchant archive must be scoped to the signed-in merchant')
assert.ok(adminFunction.includes('archived_at') && merchantPortalFunction.includes('archived_at'), 'order archive metadata must be enforced by both server functions')
assert.ok(storeCss.includes('@keyframes storeCardLeafRainVisible') && storeCss.includes('@keyframes storeCardCashFallVisible') && storeCss.includes('@keyframes storeCardAuroraVisible'), 'developer card leaf, cash and aurora effects must have visible card-height trajectories')
assert.ok(storeCss.includes('position:absolute!important;inset:0!important;z-index:0!important') && storeCss.includes('translate3d(calc(var(--fx-drift)*-1),260px,0)'), 'developer card effect layers must be positioned over the full card and particles must travel through the card')
assert.ok(storeCss.includes('@keyframes storeIdleLeafDriftVisible'), 'inactive developer cards must show the visible idle-leaf animation')
assert.ok(!storeCss.includes('animation:none!important;will-change:auto!important'), 'explicit developer card effects must not be disabled by reduced-motion settings')
assert.ok(storeCss.includes('animation-play-state:running!important'), 'developer card animations must remain running on mobile browsers')

console.log('AeRifvX project verification passed: routes, catalog, expiry, order cancellation and requested store effects.')
