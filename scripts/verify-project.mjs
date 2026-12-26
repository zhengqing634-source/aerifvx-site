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
const searchPage = read('../src/pages/Search.jsx')
const privacyPage = read('../src/pages/Privacy.jsx')
const sitemap = read('../public/sitemap.xml')
const pptStudioHtml = read('../public/ppt-studio-ai/index.html')
const navbar = read('../src/components/Navbar.jsx')
const siteData = read('../src/data/siteData.js')
const adminFunction = read('../supabase/functions/store-admin/index.ts')
const merchantPortalFunction = read('../supabase/functions/merchant-portal/index.ts')
const captchaComponent = read('../src/components/TurnstileCaptcha.jsx')

const shopGate = read('../src/components/ShopAccessGate.jsx')
const appRouter = read('../src/App.jsx')
const buyerSession = read('../src/services/buyerSession.js')

assert.ok(shopGate.includes('未完成 · 请先阅读公告并确认合规协议') && shopGate.includes('readAccepted(accountId)'), 'consent status must render immediately before storefront access')
assert.ok(shopGate.includes('createPortal(<div className="arx-consent-backdrop"') && shopGate.includes('document.body.style.overflow=\'hidden\''), 'store consent gate must portal to the document top layer and lock background scrolling')
assert.ok(storeCss.includes('z-index:2147483647') && storeCss.includes('@keyframes arxConsentCardIn') && storeCss.includes('translate3d(0,-34px,0)'), 'store consent card must be the highest-priority overlay with a vertical entrance animation')
assert.ok((merchantStore.match(/<ShopAccessGate buyerSession={buyerSession} \/>/g)||[]).length >= 3, 'merchant consent gate must remain mounted while loading, on error and after storefront data loads')
assert.ok(downloads.includes("import ShopAccessGate from '../components/ShopAccessGate'") && downloads.includes('<ShopAccessGate />'), 'merchant order and download route must enforce the same consent gate')
assert.ok(downloads.includes("const licenseActive = canDownload && order?.license?.status === 'active'") && downloads.includes("order.license.license_key") && downloads.includes('复制授权密钥'), 'download center must show the license key only for an active delivered license')
assert.ok(downloads.includes("const licenseRevoked = approved && merchantDeliveryReady && order?.license?.status === 'revoked'") && downloads.includes('密钥不再展示'), 'download center must never show a revoked license key')
assert.ok(downloads.includes("const merchantDeliveryReady = order?.merchant_store_slug") && downloads.includes("order?.delivery_status === 'delivered'"), 'developer downloads must also wait for the server delivery state')
assert.ok(gameStore.includes("currentOrder.license?.status === 'active'") && gameStore.includes("currentOrder.license?.status === 'expired'"), 'developer order UI must hide revoked/expired license keys')
assert.ok(merchantStore.includes("order.license?.status==='active'") && merchantStore.includes("order.license?.status==='expired'"), 'merchant order UI must hide revoked/expired license keys')
assert.ok(orderFunction.includes('license.status === "active"') && merchantFunction.includes('license.status==="active"'), 'server lookup must decrypt license keys only while the license is active')
assert.ok(orderFunction.includes('new Date(license.expires_at).getTime() > Date.now()') && merchantFunction.includes('new Date(license.expires_at).getTime()>Date.now()'), 'server lookup must not reveal expired licenses even if their status flag is stale')
assert.ok(downloads.includes('Date.parse(order.license.expires_at) > Date.now()') && gameStore.includes('Date.parse(currentOrder.license.expires_at) > Date.now()') && merchantStore.includes('Date.parse(order.license.expires_at)>Date.now()'), 'buyer interfaces must hide expired license keys by timestamp')
assert.ok(orderFunction.includes('const licenseAllowsFiles = !license || (license.status === "active"') && (orderFunction.match(/&& licenseAllowsFiles/g)||[]).length >= 2, 'developer guest and account lookups must not sign files for revoked/expired licenses')
assert.ok(merchantFunction.includes('const licenseAllowsFiles=!license||(license.status==="active"') && merchantFunction.includes('&&licenseAllowsFiles'), 'merchant lookup must not sign files for revoked/expired licenses')
assert.ok(downloads.includes('const licenseAccessAllowed = !order?.license ||') && downloads.includes('approved && merchantDeliveryReady && licenseAccessAllowed'), 'download center must close file access when a license is not valid')
assert.ok(gameStore.includes('const licenseDownloadAllowed = !currentOrder?.license ||') && gameStore.includes('currentOrder.delivery_status === \'delivered\' && licenseDownloadAllowed'), 'developer order page must gate download links by license validity')
assert.ok(merchantStore.includes('const licenseDownloadAllowed=!order?.license||') && merchantStore.includes('&&licenseDownloadAllowed'), 'merchant order page must gate download links by license validity')
assert.ok(gameStore.includes("currentOrder.delivery_status === 'awaiting_integration'") && gameStore.includes("付款已核实，正在处理交付"), 'paid orders awaiting delivery must not show the payment-reference form again')
assert.ok(gameStore.includes("currentOrder.delivery_status === 'delivered' && licenseDownloadAllowed && <button type=\"button\" className=\"primary\" onClick={goToAccountDownloads}") && gameStore.includes("currentOrder.delivery_status === 'delivered' && licenseDownloadAllowed && <div className=\"store-v2-files\""), 'developer download controls must remain hidden until delivery is complete')
assert.ok(storeCss.includes('.store-download-license-key') && storeCss.includes('body.light .store-download-license-key'), 'license delivery card must be readable in dark and light themes')
assert.ok(orderFunction.includes('body.action === "list_my_orders"') && orderFunction.includes('body.action === "lookup_my_order"'), 'buyer account order history endpoints must be available')
assert.ok(orderFunction.includes('historyDeliveryReady') && orderFunction.includes('order.payment_status === "paid" && order.payment_review_status === "approved" && historyDeliveryReady'), 'account lookup must not reveal a license before payment approval and delivery')
assert.ok(orderFunction.includes('.eq("user_id", historyAuth.user.id)') && orderFunction.includes('该订单不属于当前登录账号'), 'account order history and detail lookup must be strictly scoped to the authenticated buyer')
assert.ok(orderFunction.includes('historyBuyer.status !== "approved"') && orderFunction.includes('license.status === "active"'), 'account history must require an approved buyer and active license')
assert.ok(downloads.includes("import { buyerAuthenticatedFetch } from '../services/buyerSession'") && downloads.includes("action: 'list_my_orders'") && downloads.includes("action: 'lookup_my_order'"), 'download center must load account history and selected order details')
assert.ok(downloads.includes('订单记录（共 {orders.length} 笔）') && downloads.includes('store-download-order-select'), 'download center must let buyers switch between saved orders')
assert.ok(downloads.includes('旧版访客订单仍可使用原设备保存的订单凭证查询'), 'legacy guest orders must retain their existing credential lookup path')
assert.ok(storeCss.includes('.store-download-history') && storeCss.includes('body.light .store-download-history'), 'order history selector must support dark and light themes')
assert.ok(shopGate.includes("fetch(SUPABASE_URL+'/auth/v1/user'") && shopGate.includes('DEVELOPER_ADMIN_EMAIL') && shopGate.includes('email_confirmed_at||user.confirmed_at'), 'developer admin exemption must verify the signed-in identity with Supabase')
assert.ok(!shopGate.includes('aerifvx_merchant_session'), 'merchant sessions must not be treated as developer administrator sessions')
assert.ok(gameStore.includes('return serverProducts.length ? serverProducts : PRODUCTS'), 'developer store must retain built-in products if server catalog is empty')
assert.ok(gameStore.includes('保留可用商品列表'), 'developer store must preserve products when catalog API fails')
assert.ok(gameStore.includes('<Link className="store-v2-logout" to="/buyer-account?mode=login"') && gameStore.includes('<Link className="store-v2-logout" to="/buyer-account?mode=register"'), 'developer store account navigation must use router links')
assert.ok(merchantStore.includes('<Link className="store-v2-logout" to="/buyer-account?mode=login"') && merchantStore.includes('<Link className="store-v2-logout" to="/buyer-account?mode=register"'), 'merchant store account navigation must use router links')

assert.ok(gameStore.includes('<ShopAccessGate buyerSession={buyerSession} />'), 'developer storefront must mount the consent gate')
assert.ok(merchantStore.includes('<ShopAccessGate buyerSession={buyerSession} />'), 'merchant storefront must mount the consent gate after loading')

assert.ok(shopGate.includes('announcements.slice(0,2)') && shopGate.includes('合规使用协议'), 'both storefronts must show current announcements and compliance terms before use')
assert.ok(shopGate.includes('我已阅读并同意，继续使用') && shopGate.includes('您已拒绝本店使用协议') && shopGate.includes('返回 AeRifvX 官网首页'), 'store access requires explicit agreement and refusal must provide an exit path')
assert.ok(shopGate.includes('aerifvx_store_session') && shopGate.includes('aerifvx_store_consent_v1:'), 'developer admin and account-scoped consent keys must be present')
assert.ok(shopGate.includes('CONSENT_PREFIX+accountId') && buyerSession.includes('aerifvx_store_consent_v1:'), 'store consent must be scoped to the signed-in account')
assert.ok(buyerSession.includes('sessionStorage.removeItem(\'aerifvx_store_consent_guest_v1\')'), 'buyer logout must clear guest consent')
assert.ok(appRouter.includes('routePreloaders') && appRouter.includes("addEventListener('pointerdown', prefetch"), 'route chunks must preload on user interaction to reduce navigation latency')

const captchaFunction = read('../supabase/functions/aerifvx-captcha/index.ts')

const corsFunctionPaths = [
  '../supabase/functions/buyer-auth/index.ts',
  '../supabase/functions/developer-auth/index.ts',
  '../supabase/functions/merchant-auth/index.ts',
  '../supabase/functions/merchant-login/index.ts',
  '../supabase/functions/merchant-portal/index.ts',
  '../supabase/functions/merchant-storefront/index.ts',
  '../supabase/functions/store-admin/index.ts',
  '../supabase/functions/aerifvx-captcha/index.ts',
  '../supabase/functions/create-store-order/index.ts',
]
for (const path of corsFunctionPaths) {
  const source = read(path)
  assert.ok(source.includes('https://zhengqing634-source.github.io') && source.includes('https://aerifvx-site.pages.dev'), 'CORS allowlist must preserve GitHub Pages and Cloudflare Pages: ' + path)
  assert.ok(source.includes('responseHeaders.delete("Access-Control-Allow-Origin")') && source.includes('responseHeaders.set("Access-Control-Allow-Origin", origin)'), 'CORS response must echo only an explicitly allowlisted request origin: ' + path)
  assert.ok(!source.includes('"Access-Control-Allow-Origin": "*"'), 'wildcard CORS must not be used: ' + path)
}

assert.ok(captchaComponent.includes("setMode('fallback')") && captchaComponent.includes('TURNSTILE_TIMEOUT_MS'), 'Turnstile network failures must automatically switch to the first-party CAPTCHA')
assert.ok(captchaComponent.includes("script.dataset.aerifvxLoadState='error'") && captchaComponent.includes("script?.dataset.aerifvxLoadState==='error'"), 'failed Turnstile scripts must be reset before retry')
assert.ok(captchaComponent.includes('clearTimeout(timeoutId);timeoutId=null'), 'Turnstile load timeout must stop once its API is ready')
assert.ok(captchaComponent.includes("data.proof") && captchaComponent.includes("notify(data.proof)"), 'CAPTCHA client must only emit a server-issued proof')
assert.ok(captchaFunction.includes('TURNSTILE_SECRET_KEY') && captchaFunction.includes('siteverify'), 'Turnstile tokens must be verified server-side')
assert.ok(captchaFunction.includes('issue_aerifvx_captcha') && captchaFunction.includes('verify_aerifvx_captcha'), 'first-party fallback CAPTCHA must use server-side challenge verification')
assert.ok(captchaFunction.includes('issue_aerifvx_turnstile_proof') && captchaFunction.includes('expires_in: 120'), 'Turnstile proof must remain short-lived and server-issued')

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
assert.ok(app.includes("path=\"/search\"") && app.includes("import('./pages/Search')"), 'site search route must be registered')
assert.ok(app.includes("path=\"/privacy\"") && app.includes("import('./pages/Privacy')"), 'privacy center route must be registered')
assert.ok(privacyPage.includes('保存期限') && privacyPage.includes('Supabase') && privacyPage.includes('钱包私钥'), 'privacy center must explain data retention, backend service and sensitive-information safety')
assert.ok(siteData.includes("{ label: '隐私与安全中心', to: '/privacy' }") && searchPage.includes("to: '/privacy'"), 'privacy center must be discoverable from footer and site search')
assert.ok(sitemap.includes('/ppt-studio-ai/'), 'sitemap must include the standalone PPT Studio application')
assert.ok(pptStudioHtml.includes('rel="canonical"') && pptStudioHtml.includes('og:url'), 'standalone PPT Studio must declare canonical and social URLs')
assert.ok(navbar.includes("to: '/search'") && siteData.includes("{ label: '站内搜索', to: '/search' }"), 'site search must be discoverable from navigation and footer')
assert.ok(navbar.includes('aria-controls="aerifvx-mobile-navigation"') && navbar.includes('aria-expanded={open}') && navbar.includes("inert={!open ? '' : undefined}"), 'mobile navigation must expose state and disable hidden menu focus targets')
assert.ok(navbar.includes("event.key === 'Escape'") && navbar.includes('document.addEventListener(\'keydown\', onKeyDown)') && navbar.includes('burgerRef.current?.focus()'), 'mobile navigation must support Escape, focus trapping and focus restoration')
assert.ok(navbar.includes('previousOverflow') && navbar.includes('window.cancelAnimationFrame(focusFrame)'), 'mobile navigation must restore prior scroll state and clean up focus scheduling')
const particleField = read('../src/components/ParticleField.jsx')
assert.ok(particleField.includes('document.hidden') && particleField.includes('visibilitychange'), 'particle animation must pause when the document is in the background')
assert.ok(particleField.includes('IntersectionObserver') && particleField.includes('inViewport'), 'particle animation must pause outside the viewport')
assert.ok(particleField.includes('coarsePointer ? 30 : 40') && particleField.includes('coarsePointer ? 1.5 : 2'), 'particle rendering must use a lighter mobile frame rate and pixel ratio')
assert.ok(particleField.includes('observer?.disconnect()') && particleField.includes('cancelAnimationFrame(raf)'), 'particle animation must clean up observers and animation frames')

assert.ok(searchPage.includes('aria-label="站内搜索"') && searchPage.includes('navigator') === false, 'site search should be accessible and remain local-only')
assert.ok(searchPage.includes(String.raw`split(/\s+/)`), 'site search must split multi-keyword queries on whitespace')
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
assert.ok(adminFunction.includes('body.action === "archive_all_pending_orders"') && adminFunction.includes('.eq("payment_review_status", "not_submitted")'), 'developer bulk archive must exclude orders already submitted for payment review')
assert.ok(merchantPortalFunction.includes('action === "merchant_archive_all_pending_orders"') && merchantPortalFunction.includes('.eq("payment_review_status", "not_submitted")'), 'merchant bulk archive must exclude orders already submitted for payment review')
assert.ok(adminPage.includes("order.payment_review_status === 'not_submitted'") && adminPage.includes('尚未提交付款审核的订单'), 'bulk archive UI must accurately describe and count only unsubmitted orders')

assert.ok(merchantPortalFunction.includes('action === "merchant_archive_order"') && merchantPortalFunction.includes('eq("merchant_id", merchant.id)'), 'merchant archive must be scoped to the signed-in merchant')
assert.ok(adminFunction.includes('archived_at') && merchantPortalFunction.includes('archived_at'), 'order archive metadata must be enforced by both server functions')
assert.ok(storeCss.includes('@keyframes storeCardLeafRainVisible') && storeCss.includes('@keyframes storeCardCashFallVisible') && storeCss.includes('@keyframes storeCardAuroraVisible'), 'developer card leaf, cash and aurora effects must have visible card-height trajectories')
assert.ok(storeCss.includes('position:absolute!important;inset:0!important;z-index:0!important') && storeCss.includes('translate3d(calc(var(--fx-drift)*-1),260px,0)'), 'developer card effect layers must be positioned over the full card and particles must travel through the card')
assert.ok(storeCss.includes('@keyframes storeIdleLeafDriftVisible'), 'inactive developer cards must show the visible idle-leaf animation')
assert.ok(!storeCss.includes('animation:none!important;will-change:auto!important'), 'explicit developer card effects must not be disabled by reduced-motion settings')
assert.ok(storeCss.includes('animation-play-state:running!important'), 'developer card animations must remain running on mobile browsers')

console.log('AeRifvX project verification passed: routes, catalog, expiry, order cancellation and requested store effects.')

const otaClient = read('../src/services/androidOta.js')
const otaManifest = JSON.parse(read('../public/updates/android/stable.json'))
const capacitorConfig = JSON.parse(read('../capacitor.config.json'))
const otaWorkflow = read('../.github/workflows/publish-android-ota.yml')
assert.ok(otaClient.includes('CapacitorUpdater.notifyAppReady()') && otaClient.includes('CapacitorUpdater.download(') && otaClient.includes('CapacitorUpdater.next('), 'Android OTA must acknowledge startup, download and queue updates')
assert.ok(otaClient.includes('Capacitor.getPlatform() !== \'android\'') && otaClient.includes('isTrustedBundleUrl'), 'OTA client must be Android-only and restrict bundle hosts/paths')
assert.ok(otaClient.includes('manifest.checksum') && otaClient.includes('getNextBundle'), 'OTA client must verify bundle checksum and avoid duplicate queued downloads')
assert.equal(capacitorConfig.plugins.CapacitorUpdater.autoUpdate, false, 'OTA activation must remain explicitly controlled by the AeRifvX client')
assert.equal(otaManifest.enabled, false, 'OTA publishing must remain disabled until a manual release')
assert.ok(otaWorkflow.includes('workflow_dispatch:') && otaWorkflow.includes('confirm_publish') && otaWorkflow.includes('npm test'), 'OTA release must require a manual confirmation and pass project tests')
assert.ok(!otaWorkflow.includes('on:\\n  push:'), 'OTA publishing must not run automatically on source pushes')

console.log('AeRifvX OTA verification passed: Android-only activation, checksum validation, manual publishing gate.')
