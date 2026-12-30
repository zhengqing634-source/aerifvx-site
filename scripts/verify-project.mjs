import fs from 'node:fs'
import assert from 'node:assert/strict'

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
const gameStore = read('../src/pages/GameStore.jsx')
const merchantStore = read('../src/pages/MerchantStorefront.jsx')
const buyerAccount = read('../src/pages/BuyerAccount.jsx')
const buyerRecovery = read('../src/pages/BuyerPasswordRecovery.jsx')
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
const merchantLoginFunction = read('../supabase/functions/merchant-login/index.ts')
const buyerAuthFunction = read('../supabase/functions/buyer-auth/index.ts')
const deviceBindingMigration = read('../supabase/migrations/20261226061510_unify_buyer_merchant_device_binding.sql')
const pendingMediaMigration = read('../supabase/migrations/20261226062639_allow_pending_merchants_to_prepare_store_media.sql')
const storagePrivateMigration = read('../supabase/migrations/20261226062300_move_merchant_storage_upload_guard_to_private_schema.sql')
const duplicateIndexMigration = read('../supabase/migrations/20261226062321_drop_duplicate_buyer_username_index.sql')
const accountDeviceHelper = read('../src/services/accountDevice.js')
const merchantAdminLogin = read('../src/pages/MerchantAdminLogin.jsx')
const captchaComponent = read('../src/components/TurnstileCaptcha.jsx')

const migrationFiles = fs.readdirSync(new URL('../supabase/migrations/', import.meta.url)).filter(name => name.endsWith('.sql'))
const migrationVersions = migrationFiles.map(name => name.slice(0, 14))
assert.ok(migrationFiles.every(name => name.length > 19 && name[14] === '_' && [...name.slice(0, 14)].every(char => char >= '0' && char <= '9')), 'every SQL migration must use a 14-digit version prefix')
assert.equal(new Set(migrationVersions).size, migrationVersions.length, 'SQL migration version prefixes must be unique')


const shopGate = read('../src/components/ShopAccessGate.jsx')
const appRouter = read('../src/App.jsx')
const buyerSession = read('../src/services/buyerSession.js')
assert.ok(buyerSession.includes('async function refreshBuyerSession(session)') && buyerSession.includes('waitForRotatedSession(session.refresh_token)'), 'buyer session refresh must handle refresh-token rotation across browser tabs')
assert.ok(buyerSession.includes('if (!current?.access_token || !current.refresh_token) return null') && buyerSession.includes('用户若在续期请求途中主动退出'), 'buyer session refresh must not restore a session after explicit logout')
assert.ok(buyerSession.includes('系统不会自动退出账号') && !buyerSession.includes('clearBuyerSession()\n      throw error'), 'temporary refresh failures must preserve the saved buyer session')
assert.ok(buyerSession.includes('if (response.status === 401 && session.refresh_token)') && buyerSession.includes('response = await send(session)'), 'buyer authenticated requests must retry once after successful token rotation')
assert.ok(buyerSession.includes('return { response, session, refreshError: error }'), 'buyer refresh errors must be surfaced without silently clearing the session')

assert.ok(shopGate.includes('未完成 · 请先阅读公告并确认合规协议') && shopGate.includes('readAccepted(accountId)'), 'consent status must render immediately before storefront access')
assert.ok(shopGate.includes('createPortal(<div className="arx-consent-backdrop"') && shopGate.includes('document.body.style.overflow=\'hidden\''), 'store consent gate must portal to the document top layer and lock background scrolling')
assert.ok(storeCss.includes('z-index:2147483647') && storeCss.includes('@keyframes arxConsentCardIn') && storeCss.includes('translate3d(0,-34px,0)'), 'store consent card must be the highest-priority overlay with a vertical entrance animation')
assert.ok((merchantStore.match(/<ShopAccessGate buyerSession={buyerSession} \/>/g)||[]).length >= 3, 'merchant consent gate must remain mounted while loading, on error and after storefront data loads')
assert.ok(buyerAccount.includes("import {useLocation} from 'react-router-dom'") && buyerAccount.includes('new URLSearchParams(location.search)') && buyerAccount.includes('setMode(requestedMode)'), 'buyer login/register mode must follow the current route query')
assert.ok(merchantStore.includes("setOrder(JSON.parse(localStorage.getItem('aerifvx_merchant_order_'+slug)||'null'))") && merchantStore.includes("setSelected('')"), 'navigating between merchant slugs must load only that store order and reset stale UI state')
assert.ok(merchantStore.includes("setSelected(current=>d.products?.some(item=>item.product_id===current)?current:(d.products?.[0]?.product_id||''))"), 'merchant product selection must stay valid after store changes and refreshes')
assert.ok(merchantStore.includes('async function load(silent=false)') && merchantStore.includes("load(true)"), 'merchant background refresh must not replace the storefront with a full loading screen')
assert.ok(downloads.includes("import ShopAccessGate from '../components/ShopAccessGate'") && downloads.includes('<ShopAccessGate />'), 'merchant order and download route must enforce the same consent gate')
assert.ok(downloads.includes("const licenseActive = canDownload && order?.license?.status === 'active'") && downloads.includes("order.license.license_key") && downloads.includes('复制授权密钥'), 'download center must show the license key only for an active delivered license')
assert.ok(downloads.includes("const licenseRevoked = approved && merchantDeliveryReady && order?.license?.status === 'revoked'") && downloads.includes('密钥不再展示'), 'download center must never show a revoked license key')
assert.ok(downloads.includes("const merchantDeliveryReady = order?.merchant_store_slug") && downloads.includes("order?.delivery_status === 'delivered'"), 'developer downloads must also wait for the server delivery state')
assert.ok(gameStore.includes("currentOrder.license?.status === 'active'") && gameStore.includes("currentOrder.license?.status === 'expired'"), 'developer order UI must hide revoked/expired license keys')
assert.ok(merchantStore.includes("order.license?.status==='active'") && merchantStore.includes("order.license?.status==='expired'"), 'merchant order UI must hide revoked/expired license keys')
assert.ok(orderFunction.includes('license.status === "active"') && merchantFunction.includes('license.status==="active"'), 'server lookup must decrypt license keys only while the license is active')
assert.ok(orderFunction.includes('licenseExpiry > Date.now()') && merchantFunction.includes('licenseExpiry>Date.now()'), 'server lookup must not reveal expired licenses even if their status flag is stale')
assert.ok(downloads.includes('Date.parse(order.license.expires_at) > Date.now()') && gameStore.includes('Date.parse(currentOrder.license.expires_at) > Date.now()') && merchantStore.includes('Date.parse(order.license.expires_at)>Date.now()'), 'buyer interfaces must hide expired license keys by timestamp')
assert.ok(orderFunction.includes('const licenseStarted = Number.isFinite(licenseStartsAt) && licenseStartsAt <= Date.now()') && (orderFunction.match(/licenseStarted && licenseExpiry > Date.now\(\)/g)||[]).length >= 2, 'developer guest and account order lookups must require license start time before key reveal and file signing')
assert.ok(merchantFunction.includes('const licenseStarted=Number.isFinite(licenseStartsAt)&&licenseStartsAt<=Date.now()') && merchantFunction.includes('licenseStarted&&licenseExpiry>Date.now()'), 'merchant order lookup must require license start time before key reveal and file signing')
assert.ok(downloads.includes('const licenseNotStarted') && downloads.includes('licenseStarted &&') && downloads.includes('授权尚未生效'), 'download center must block future-start licenses and explain their start time')
assert.ok(gameStore.includes('const licenseNotStarted') && gameStore.includes('licenseStarted &&') && gameStore.includes('授权尚未生效'), 'developer order page must block future-start licenses')
assert.ok(merchantStore.includes('const licenseNotStarted') && merchantStore.includes('licenseStarted&&') && merchantStore.includes('授权尚未生效'), 'merchant order page must block future-start licenses')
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
  assert.ok(source.includes('https://zhengqing634-source.github.io') && source.includes('https://aerifvx-site.pages.dev') && source.includes('https://ax.xavio.icu'), 'CORS allowlist must preserve GitHub Pages and Cloudflare Pages: ' + path)
  assert.ok(source.includes('responseHeaders.delete("Access-Control-Allow-Origin")') && source.includes('responseHeaders.set("Access-Control-Allow-Origin", origin)'), 'CORS response must echo only an explicitly allowlisted request origin: ' + path)
  assert.ok(!source.includes('"Access-Control-Allow-Origin": "*"'), 'wildcard CORS must not be used: ' + path)
}

assert.ok(captchaComponent.includes("setMode('fallback')") && captchaComponent.includes('TURNSTILE_TIMEOUT_MS') && captchaComponent.includes('fallbackSupported=false'), 'Turnstile fallback must be explicitly gated by the operation security policy')
assert.ok(captchaComponent.includes("script.dataset.aerifvxLoadState='error'") && captchaComponent.includes("script?.dataset.aerifvxLoadState==='error'"), 'failed Turnstile scripts must be reset before retry')
assert.ok(captchaComponent.includes('clearTimeout(timeoutId);timeoutId=null'), 'Turnstile load timeout must stop once its API is ready')
assert.ok(captchaComponent.includes("data.proof") && (captchaComponent.includes("notify(data.proof)") || captchaComponent.includes("publishProof(data.proof")), 'CAPTCHA client must only emit a server-issued proof')
assert.ok(captchaFunction.includes('TURNSTILE_SECRET_KEY') && captchaFunction.includes('siteverify'), 'Turnstile tokens must be verified server-side')
assert.ok(captchaFunction.includes('issue_aerifvx_captcha') && captchaFunction.includes('verify_aerifvx_captcha'), 'first-party fallback CAPTCHA must use server-side challenge verification')
assert.ok(captchaFunction.includes('issue_aerifvx_turnstile_proof') && captchaFunction.includes('expires_in: 120'), 'Turnstile proof must remain short-lived and server-issued')
assert.ok(captchaComponent.includes("publishProof(token,'原有人机验证已通过','turnstile:'"), 'Turnstile token must be passed through for Supabase Auth to validate once')
assert.ok(captchaComponent.includes('if(!fallbackSupported)') && captchaComponent.includes('备用图形验证码不能替代'), 'Auth-required operations must never silently downgrade to the first-party fallback')
assert.ok(captchaComponent.includes('function retryTurnstile()') && captchaComponent.includes('重新加载原有人机验证'), 'Auth-required operations must expose a safe Turnstile retry when the widget fails')
assert.ok(buyerAccount.includes("fallbackSupported={mode==='register'&&method==='username'||awaitingOtp}") && buyerAccount.includes('fallbackSupported={true}'), 'buyer fallback must be limited to username registration, OTP confirmation and recovery-code operations')
assert.ok(buyerRecovery.includes('fallbackSupported={true}'), 'buyer recovery-code reset must support first-party CAPTCHA')
assert.ok(merchantPortal.includes("fallbackSupported={(mode==='register'&&method==='username')||(mode==='recover'&&method==='username')}") && merchantPortal.includes('fallbackSupported={true}'), 'merchant fallback must be limited to edge-verified username and recovery actions')
assert.ok(merchantAdminLogin.includes('fallbackSupported={false}') && adminPage.includes('fallbackSupported={false}'), 'merchant and developer password login must retain Supabase Auth Turnstile requirements')
for (const path of ['../supabase/functions/developer-auth/index.ts','../supabase/functions/merchant-auth/index.ts','../supabase/functions/merchant-login/index.ts']) {
 const source = read(path)
 assert.ok(source.includes('startsWith("turnstile:")') && source.includes('captchaToken'), 'Supabase Auth entrypoints must receive the original Turnstile token: ' + path)
 assert.ok(!source.includes('consume_aerifvx_captcha_proof'), 'Auth entrypoints must not redeem the same Turnstile token before Supabase Auth: ' + path)
}
const buyerAuth = read('../supabase/functions/buyer-auth/index.ts')
assert.ok(buyerAuth.includes('options:{captchaToken}') && buyerAuth.includes('verifyTurnstileToken'), 'Buyer Auth must pass Turnstile tokens to Auth and server-verify tokens for non-Auth actions')
assert.ok(captchaFunction.includes('const GLYPH_ROWS') && captchaFunction.includes('function randomInt') && captchaFunction.includes('<rect') && !captchaFunction.includes('<text'), 'fallback CAPTCHA must render randomized vector glyphs without exposing the answer as SVG text')
assert.ok(captchaFunction.includes('CAPTCHA_ALPHABET') && captchaFunction.includes('Unsupported CAPTCHA glyph'), 'fallback CAPTCHA glyph map must match the generated alphabet and reject unmapped characters')
const captchaAlphabet = captchaFunction.match(/const CAPTCHA_ALPHABET = "([^"]+)"/)?.[1] || ''
const captchaGlyphKeys = captchaFunction.split('\n').map(line => line.trim()).filter(line => line[0] === '"' && line[2] === '"' && line.slice(3, 6) === ': [').map(line => line[1])
assert.ok(captchaAlphabet.length === 32 && [...captchaAlphabet].every(char => captchaGlyphKeys.includes(char)), 'fallback CAPTCHA must provide a vector glyph for every generated character')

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
assert.ok(adminPage.includes('async function refreshMerchantSession') && adminPage.includes('response.status === 401 && currentSession.refresh_token') && adminPage.includes('merchantRefreshPromiseRef'), 'merchant admin dashboard must refresh expired access tokens and retry once')
assert.ok(merchantPortal.includes('async function refreshMerchantSession') && merchantPortal.includes('r.status===401&&current?.refresh_token') && merchantPortal.includes('merchantRefreshPromiseRef'), 'merchant portal must refresh expired access tokens and retry once')
assert.ok(merchantPortal.includes('let latestSession=s') && merchantPortal.includes('const next={...latestSession,merchant_slug:merchantData.slug}'), 'merchant profile reload must preserve a concurrently rotated refresh token')
assert.ok(storeCss.includes('storePriceAmbientGlow 5.8s ease-in-out infinite!important') && storeCss.includes('@keyframes storePriceAmbientGlow'), 'developer price cards must retain the soft ambient glow effect')
assert.ok(storeCss.includes('.merchant-public-product:before,\n.merchant-public-checkout:before') && storeCss.includes('content:none!important;'), 'legacy scan-line must be removed from merchant storefront and checkout cards')

assert.ok(adminPage.includes("action: 'list_order_history'") && adminPage.includes("action: 'archive_order'") && adminPage.includes("action: 'merchant_archive_order'"), 'developer and merchant order history archive actions missing')
assert.ok(adminPage.includes('className="admin-order-accordion"') && adminPage.includes('删除历史记录'), 'order review and history accordion UI missing')
assert.ok(adminFunction.includes('body.action === "list_order_history"') && adminFunction.includes('body.action === "archive_order"') && adminFunction.includes('archived_at'), 'developer order archive API missing')
assert.ok(adminFunction.includes('body.action === "archive_all_pending_orders"') && adminFunction.includes('.eq("payment_review_status", "not_submitted")'), 'developer bulk archive must exclude orders already submitted for payment review')
assert.ok(merchantPortalFunction.includes('action === "merchant_archive_all_pending_orders"') && merchantPortalFunction.includes('.eq("payment_review_status", "not_submitted")'), 'merchant bulk archive must exclude orders already submitted for payment review')
assert.ok(merchantPortalFunction.includes('action === "register_username"') && merchantPortalFunction.includes('action === "complete_email_registration"') && merchantPortalFunction.includes('bind_store_account_device_multi') && merchantPortalFunction.includes('p_device_hashes: [merchantDeviceHash, buyerDeviceHash]'), 'merchant registration must enforce the shared device/account limit')
assert.ok(merchantPortalFunction.includes('action === "profile"') && !merchantPortalFunction.includes('if (body.device_id) {\\n        const deviceBinding = await bindAccountDevice'), 'merchant profile/login must not enforce a device limit')
assert.ok(merchantLoginFunction.includes('readJsonBody(req)') && !merchantLoginFunction.includes('bind_store_account_device_multi') && !merchantLoginFunction.includes('DEVICE_ACCOUNT_LIMIT') && !merchantLoginFunction.includes('DEVICE_ID_REQUIRED'), 'merchant password login must not enforce a device limit while retaining bounded request parsing')
assert.ok(buyerAuthFunction.includes('bind_store_account_device_multi') && buyerAuthFunction.includes('merchantDeviceHash'), 'buyer registration/login must count legacy merchant and buyer device fingerprints together')
assert.ok(deviceBindingMigration.includes('cardinality(p_device_hashes) <> 2') && deviceBindingMigration.includes('WHERE device_hash = ANY(p_device_hashes)') && deviceBindingMigration.includes('ORDER BY candidate'), 'device binding RPC must merge both legacy aliases and lock them deterministically')
assert.ok(pendingMediaMigration.includes("m.status IN ('pending', 'approved')") && pendingMediaMigration.includes("p_bucket_id = 'store-project-files'") && pendingMediaMigration.includes("m.status = 'approved'"), 'pending merchants may prepare media, while large private project files require approval and an active service')
assert.ok(storagePrivateMigration.includes('private.can_upload_merchant_storage_object') && storagePrivateMigration.includes('DROP FUNCTION public.can_upload_merchant_storage_object'), 'Storage upload guard must live outside the exposed public API schema')
assert.ok(duplicateIndexMigration.includes('DROP INDEX IF EXISTS private.store_buyer_accounts_username_lower_key'), 'duplicate buyer username index must be removed while retaining the original unique index')
assert.ok(adminPage.includes("new Date(license.expires_at).getTime()<=Date.now()?'已过期'") && adminPage.includes("new Date(license.expires_at).getTime() <= Date.now() ? '已过期'") && adminPage.includes("new Date(license.expires_at).getTime()>Date.now()"), 'admin license review must display stale active licenses as expired and hide invalid revoke actions')
assert.ok(accountDeviceHelper.includes('aerifvx_account_device_v1') && merchantPortal.includes('profile(s,true)') && merchantPortal.includes('...getAccountDeviceInfo()') && buyerAccount.includes("import {getAccountDeviceInfo} from '../services/accountDevice'") && buyerAccount.includes('...getAccountDeviceInfo()'), 'buyer and merchant login flows must reuse the same browser device identifier')
assert.ok(merchantAdminLogin.includes('...getAccountDeviceInfo()') && adminPage.includes('...getAccountDeviceInfo()'), 'all merchant password login entry points must submit the same device identifier')
assert.ok(buyerAuthFunction.includes('buyer email registration cleanup failed') && buyerAuthFunction.includes('buyer username registration cleanup failed') && buyerAuthFunction.includes('await bind(data.user.id);\n   const {data:approved'), 'buyer registration must clean up rejected device bindings and verify the device before approving email accounts')
assert.ok(merchantPortalFunction.includes('await supabase.auth.admin.deleteUser(created.user.id)') && merchantPortalFunction.includes('await supabase.auth.admin.deleteUser(user.id)') && merchantPortalFunction.includes('DEVICE_ACCOUNT_LIMIT'), 'merchant registration must remove newly created accounts if device binding fails')
assert.ok(merchantLoginFunction.includes('merchantAccount') && merchantLoginFunction.includes('MERCHANT_ACCOUNT_REQUIRED'), 'buyer-only auth accounts must not be counted as merchant logins')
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

const developerStorageMigration = read('../supabase/migrations/20261226064733_allow_developer_admin_uploads_to_private_project_bucket.sql')
const developerAdminUpload = read('../src/pages/GameStoreAdmin.jsx')
assert.ok(developerAdminUpload.includes("uploadOne(runtimeFile, 'developer')") && developerAdminUpload.includes("uploadOne(sourceFile, 'developer-source')"), 'developer runtime and source uploads must use the dedicated developer storage folders')
assert.ok(developerStorageMigration.includes("lower(u.email) = 'zhengqing634@gmail.com'") && developerStorageMigration.includes('u.email_confirmed_at IS NOT NULL'), 'developer Storage uploads must require the confirmed first-party admin identity')
assert.ok(developerStorageMigration.includes("v_parts[2] IN ('developer', 'developer-source')") && developerStorageMigration.includes('cardinality(v_parts) = 3'), 'developer Storage uploads must be restricted to exact developer path shapes')
assert.ok(developerStorageMigration.includes("m.status = 'approved'") && developerStorageMigration.includes('m.server_enabled = true') && developerStorageMigration.includes('m.server_expires_at > now()'), 'merchant project-file upload checks must remain unchanged and require active service')
console.log('AeRifvX developer Storage verification passed: admin-only developer uploads and unchanged merchant gates.')


// Shared Liquid Glass storefront navigation must stay consistent and accessible.
assert.ok(gameStore.includes('className="store-v2-actionbar arx-liquid-nav"') && merchantStore.includes('className="store-v2-actionbar arx-liquid-nav"'), 'developer and merchant storefronts must share the Liquid Glass navigation');
for (const label of ['店铺首页','全部商品','订单与下载','商家入口','立即选购']) {
  assert.ok(gameStore.includes(label) && merchantStore.includes(label), 'both storefront navigations must expose the shared entry: ' + label);
}
assert.ok(gameStore.includes('to="/game-store-admin">开发商管理</Link>'), 'developer storefront must expose the developer administrator entry in the top navigation');
assert.ok(gameStore.includes('id="store-v2-catalog"') && gameStore.includes("scrollIntoView({behavior:'smooth',block:'start'})"), 'developer storefront catalog navigation must smoothly scroll to all products');
assert.ok(merchantStore.includes("window.scrollTo({top:0,behavior:'smooth'})") && merchantStore.includes("getElementById('merchant-products')?.scrollIntoView"), 'merchant storefront home and catalog navigation must scroll to their matching sections');
assert.ok(storeCss.includes('.store-v2-actionbar.arx-liquid-nav') && storeCss.includes('backdrop-filter:blur(24px)') && storeCss.includes('arxLiquidNavShine'), 'Liquid Glass navigation must include translucent blur, specular sheen and interaction motion');
assert.ok(storeCss.includes('body.light .store-v2-actionbar.arx-liquid-nav') && storeCss.includes('prefers-reduced-motion:reduce'), 'Liquid Glass navigation must support light theme and reduced-motion preferences');


// Public market-data providers must be allowed by the site's Content Security Policy.
const siteHtml = read('../index.html');
assert.ok(siteHtml.includes('connect-src') && siteHtml.includes('https://api.coingecko.com') && siteHtml.includes('https://api.dexscreener.com'), 'CSP must allow both configured LIT market-data providers');

// Cloudflare Pages should emit baseline browser security headers without changing app routing.
const responseHeaders = read('../public/_headers');
for (const header of ['X-Content-Type-Options: nosniff','Referrer-Policy: strict-origin-when-cross-origin','X-Frame-Options: DENY','Permissions-Policy: camera=(), microphone=(), geolocation=()','Strict-Transport-Security: max-age=31536000']) {
  assert.ok(responseHeaders.includes(header), 'Cloudflare Pages security headers must include ' + header);
}

// Cloudflare Pages must enforce the same origin allowlist as the document CSP.
const enforcedCsp = responseHeaders.match(/Content-Security-Policy:\s*(.+)/)?.[1] || ''
for (const directive of ["default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-src 'self' https://challenges.cloudflare.com", "form-action 'self'", "upgrade-insecure-requests"]) {
  assert.ok(enforcedCsp.includes(directive), 'response CSP must enforce ' + directive)
}
const connectDirective = enforcedCsp.split(';').map(value => value.trim()).find(value => value.startsWith('connect-src ')) || ''
const connectOrigins = new Set(connectDirective.split(/\s+/).filter(value => /^https?:\/\//.test(value)).map(value => new URL(value).origin))
assert.ok(connectDirective.includes("'self'") && connectOrigins.has('https://pgcveuohlpvygipzbqio.supabase.co') && connectOrigins.has('https://api.coingecko.com') && connectOrigins.has('https://api.dexscreener.com'), 'response CSP must preserve the exact configured Supabase and market-data origins')
assert.ok(responseHeaders.includes('X-Permitted-Cross-Domain-Policies: none') && responseHeaders.includes('X-DNS-Prefetch-Control: off'), 'Cloudflare Pages must disable legacy cross-domain policies and DNS prefetch')

// Dependency automation is review-only: it opens PRs rather than silently upgrading production packages.
const dependabot = read('../.github/dependabot.yml');
assert.ok(dependabot.includes('package-ecosystem: npm') && dependabot.includes('package-ecosystem: github-actions') && dependabot.includes('interval: weekly'), 'Dependabot must monitor npm and GitHub Actions dependencies weekly');
console.log('AeRifvX CSP, response-header and dependency-maintenance checks passed.');


// PWA and browser regression safeguards.
const pwaManifest = JSON.parse(read('../public/manifest.webmanifest'))
const serviceWorker = read('../public/sw.js')
const mainEntry = read('../src/main.jsx')
assert.equal(pwaManifest.name, 'AeRifvX 加密生态技术有限公司', 'PWA manifest must identify the official AeRifvX site')
assert.equal(pwaManifest.display, 'standalone', 'PWA must support standalone installation')
assert.ok(pwaManifest.icons.some(icon => icon.src === './aerifvx-icon.svg'), 'PWA must declare the branded install icon')
assert.ok(serviceWorker.includes('Never cache API/auth/payment/order/license/download/OTA responses') && serviceWorker.includes('request.mode === \'navigate\''), 'service worker must exclude all sensitive API traffic and use an offline navigation fallback')
assert.ok(serviceWorker.includes('isHashedAsset') && serviceWorker.includes('aerifvx-static-'), 'service worker must cache only versioned static assets and clean old cache versions')
assert.ok(mainEntry.includes("import.meta.env.PROD") && mainEntry.includes('!Capacitor.isNativePlatform()') && mainEntry.includes("serviceWorker.register"), 'PWA service worker must only register in web production, never in the native app')
assert.ok(fs.existsSync(new URL('../public/offline.html', import.meta.url)), 'PWA offline fallback page must exist')
console.log('AeRifvX PWA manifest, offline boundary and service-worker safeguards passed.')


// The public developer admin entry and shared control feedback must remain
// present on the website; these checks do not invoke the APK build workflow.
const interactionHook = read('../src/hooks/useStoreInteractionEffects.js')
assert.ok(gameStore.includes('useStoreInteractionEffects()') && merchantStore.includes('useStoreInteractionEffects()'), 'both storefronts must load shared interaction feedback')
assert.ok(interactionHook.includes('pointerdown') && interactionHook.includes('arx-ripple-active'), 'click feedback must be delegated and pointer-position aware')
assert.ok(storeCss.includes('arxStoreControlRipple') && storeCss.includes('scroll-snap-type:x proximity'), 'store controls and mobile navigation must include ripple and swipe feedback')
console.log('AeRifvX developer admin entry and storefront interaction checks passed.')


// Developer admin entry must lead to the real existing route and remain
// protected by the administrator authentication flow.
const appSource = read('../src/App.jsx')
const developerAdminSource = read('../src/pages/GameStoreAdmin.jsx')
assert.ok(appSource.includes('path="/game-store-admin"') && appSource.includes('element={<GameStoreAdmin />}'), 'developer administrator route must remain registered in the website router')
assert.ok(developerAdminSource.includes("const ADMIN_EMAIL = 'zhengqing634@gmail.com'") && developerAdminSource.includes("authUser?.email?.toLowerCase() !== ADMIN_EMAIL"), 'developer admin page must continue verifying the administrator identity server session')
console.log('AeRifvX developer administrator route and identity checks passed.')


const globalStyles = read('../src/styles/global.css')
const storeStyles = read('../src/styles/store.css')
assert.ok(globalStyles.includes('body.light .btn--primary,') && globalStyles.includes('background:#174b70!important;') && globalStyles.includes('-webkit-text-fill-color:#fff!important;'), 'light theme primary buttons must use a high-contrast dark surface and white text')
assert.ok(globalStyles.includes('--text-on-light-faint:#64788b;') && globalStyles.includes('body.light input::placeholder'), 'light theme faint text and form placeholders must remain readable')
assert.ok(storeStyles.includes('body.light .store-v2{--sv-muted:#536b80;}') && storeStyles.includes('body.light .store-v2 input::placeholder') && storeStyles.includes('body.light .store-v2 .store-v2-filter button.active'), 'light theme storefront muted text, placeholders and selected controls must have explicit contrast')
assert.ok(storeStyles.includes('body.light .merchant-store-account-main h3{color:#1e4563!important;}') && storeStyles.includes('body.light .merchant-product-detail-heading h3'), 'merchant account and product detail text must be legible in light mode')
const merchantPortalStyles = read('../src/pages/MerchantPortal.jsx')
const merchantAdminStyles = read('../src/pages/GameStoreAdmin.jsx')
assert.ok(merchantPortalStyles.includes('variant="fluent-bar"') && merchantPortalStyles.includes('maintenance-refresh-button') && merchantPortalStyles.includes('refreshMaintenanceStatus'), 'maintenance refresh action must show the Fluent horizontal progress indicator and prevent duplicate refreshes')
assert.ok(merchantPortalStyles.includes('maintenanceRemainingSeconds') && merchantPortalStyles.includes('formatMaintenanceDuration') && merchantPortalStyles.includes('setInterval(()=>setNow(Date.now()),1000)') && merchantPortalStyles.includes('Math.ceil(remainingMs/1000)'), 'merchant maintenance quota must count down at one-second precision')
assert.ok(merchantPortalStyles.includes('maintenanceUsedSeconds') && merchantPortalStyles.includes('历史维护额度（已使用）') && merchantPortalStyles.includes('Math.min(granted,elapsed)') && merchantPortalStyles.includes('maintenanceUsedSeconds(credits,now)'), 'historical maintenance usage must count up across all grant sources at one-second precision, capped at total granted seconds')
assert.ok(merchantAdminStyles.includes('formatMaintenanceCountdown') && merchantAdminStyles.includes('setNow(Date.now()),1000') && merchantAdminStyles.includes('Math.ceil(remainingMs/1000)'), 'merchant admin view must also display a live second-precision maintenance countdown')
assert.ok(storeStyles.includes('.maintenance-refresh-loading .arx-loading--fluent-bar') && storeStyles.includes('.maintenance-refresh-button:disabled') && storeStyles.includes('arxMaintenanceFluentSweep') && merchantPortalStyles.includes('aria-busy={maintenanceRefreshing}'), 'maintenance refresh progress bar must have dedicated styling and a clear loading state')
const routeLoaderSource = read('../src/components/RouteLoader.jsx')
assert.ok(merchantPortalStyles.includes("const denominator=item.key==='legacy'?item.capacitySeconds:totalSeconds") && merchantPortalStyles.includes('item.seconds/denominator*100') && merchantPortalStyles.includes("'--maintenance-credit-percent':percent+'%'") && merchantPortalStyles.includes('percent.toFixed(3)') && merchantPortalStyles.includes('aria-valuenow={Number(percent.toFixed(4))}') && merchantPortalStyles.includes('data-live-second={Math.floor(now/1000)%2}') && merchantPortalStyles.includes('maintenance-credit-live-edge') && merchantPortalStyles.includes('全部维护额度累计已使用比例') && storeStyles.includes('width:var(--maintenance-credit-percent,0%)!important') && storeStyles.includes('data-live-second="1"') && storeStyles.includes('maintenanceCreditLiveSweep') && storeStyles.includes('visible one-second heartbeat'), 'purchase/gift bars must show their share of remaining quota while historical used time grows against total granted quota, all with live feedback')
assert.ok(merchantPortalStyles.includes('merchant-connect-overlay') && merchantPortalStyles.includes('setMerchantConnecting(true)') && merchantPortalStyles.includes('variant="fluent-bar"') && merchantPortalStyles.includes('正在连接商家管理中心并同步资料'), 'merchant management connection must show the Fluent horizontal loading overlay')
assert.ok(routeLoaderSource.includes('LoadingIndicator') && routeLoaderSource.includes('variant="fluent-bar"'), 'lazy route transitions must use the same Fluent horizontal loading animation')

const twoAccountDeviceLimitMigration = read('../supabase/migrations/20261227124953_restore_two_account_device_limit.sql')
assert.ok(twoAccountDeviceLimitMigration.includes('IF v_count >= 2') && twoAccountDeviceLimitMigration.includes('row_number() OVER') && twoAccountDeviceLimitMigration.includes('device_rank <= 2'), 'device binding must restore the two-account limit and deterministically grandfather only the first two existing accounts')
assert.ok(buyerAuthFunction.includes('已达到2个账号上限'), 'buyer account limit error must remain enforced')
assert.ok(buyerAccount.includes('最多绑定2个普通用户/商家账号'), 'buyer account UI must explain the two-account device limit')


// Merchant-owned products must require the four hard fields from the brief:
// product name, price, original runtime file and complete source ZIP.
assert.ok(merchantPortal.includes('!customName.trim()') && merchantPortal.includes('if(!file)') && merchantPortal.includes('if(!source)'), 'merchant self-published products must require name, original runtime file and source ZIP')
assert.ok(merchantPortal.includes('商品名称 <span>· 发布必填') && merchantPortal.includes('商品原始运行文件 <span>· 发布必填') && merchantPortal.includes('完整源码工程文件 <span>· 发布必填'), 'merchant product form must visibly mark the required fields')
assert.ok(merchantPortalFunction.includes('PRODUCT_NAME_REQUIRED') && merchantPortalFunction.includes('RUNTIME_FILE_REQUIRED') && merchantPortalFunction.includes('SOURCE_FILE_REQUIRED'), 'merchant product publish API must independently reject missing required fields')


// Default website entry must open the full storefront while preserving the company homepage as /home.
assert.ok(appSource.includes('path="/" element={<Navigate to="/game-store" replace />}'), 'root route must redirect visitors to the storefront')
assert.ok(appSource.includes('path="/home" element={<Home />}'), 'company homepage must remain available at /home')
assert.ok(appSource.includes('[/^\\/home(?:\\/|$)/, () => import(\'./pages/Home\')]') && appSource.includes("const GameStore = lazyWithRetry(() => import('./pages/GameStore'))") && read('../vite.config.js').includes('storefrontHints') && !appSource.includes("import GameStore from './pages/GameStore'") && appSource.includes("const GameStoreAdmin = lazyWithRetry(() => import('./pages/GameStoreAdmin'))"), 'preload the default storefront and keep admin separate')
console.log('AeRifvX storefront-first landing route checks passed.')


// Authentication abuse protection must use the shared, keyed-fingerprint limiter.
const authRateLimitHelper = read('../supabase/functions/_shared/rateLimit.ts')
const developerAuthFunction = read('../supabase/functions/developer-auth/index.ts')
const merchantAuthFunction = read('../supabase/functions/merchant-auth/index.ts')
const authRateLimitMigration = read('../supabase/migrations/20261227194000_extend_auth_security_event_categories.sql')
assert.ok(authRateLimitHelper.includes('consume_activation_rate_limit') && authRateLimitHelper.includes('store-api-ip:') && authRateLimitHelper.includes('aerifvx-auth-endpoint:'), 'auth throttling must use the central IP and endpoint limiter with keyed fingerprints')
assert.ok(!authRateLimitHelper.includes('insert({ ip:') && !authRateLimitHelper.includes('clientIp,'), 'auth throttling must not persist raw IP addresses')
for (const [name, source] of [['developer auth', developerAuthFunction], ['merchant email auth', merchantAuthFunction], ['merchant login', merchantLoginFunction], ['buyer auth', buyerAuthFunction]]) {
  assert.ok(source.includes('../_shared/rateLimit.ts') && source.includes('enforceRateLimit('), name + ' must apply shared server-side rate limiting')
}
for (const category of ['auth_login','auth_registration','auth_recovery']) {
  assert.ok(authRateLimitMigration.includes("'" + category + "'"), 'security event migration must allow ' + category + ' audit events')
}
assert.ok(adminFunction.includes('supabase.auth.getUser(token)') && adminFunction.includes('user.email?.toLowerCase() !== ADMIN_EMAIL'), 'privileged store admin actions must verify the live Supabase user and developer admin identity')
assert.ok(adminFunction.includes('get_store_security_overview') && adminFunction.includes('release_store_security_ip_block'), 'security admin must retain threat review and false-positive IP release controls')
assert.ok(merchantPortalFunction.includes('supabase.auth.getUser(token)') && merchantPortalFunction.includes('.eq("user_id", user.id)'), 'merchant portal must authenticate and scope data to the current merchant account')
assert.ok(merchantFunction.includes('enforceStoreRateLimit') && orderFunction.includes('enforceStoreRateLimit'), 'storefront and order APIs must retain server-side throttling')
const securityWorkflow = read('../.github/workflows/security-audit.yml')
const codeqlWorkflow = read('../.github/workflows/codeql.yml')
const dependabotConfig = read('../.github/dependabot.yml')
assert.ok(securityWorkflow.includes('npm audit --audit-level=high') && securityWorkflow.includes('gitleaks/gitleaks-action'), 'security workflow must run dependency and secret scans')
assert.ok(codeqlWorkflow.includes('security-extended') && dependabotConfig.includes('package-ecosystem: npm') && dependabotConfig.includes('package-ecosystem: github-actions'), 'CodeQL and Dependabot must remain enabled for source and dependency security')
console.log('AeRifvX authentication throttling, admin authorization, merchant isolation and supply-chain security checks passed.')


// The public navigation keeps the corporate homepage available without making it the default landing page.
const navbarSource = read('../src/components/Navbar.jsx')
assert.ok(navbarSource.includes("{ to: '/home', label: '首页'") && navbarSource.includes('<Link to="/home" className="brand"'), 'navbar home navigation must point to the retained company homepage route')
assert.ok(appSource.includes('path="/" element={<Navigate to="/game-store" replace />}') && appSource.includes('path="/home" element={<Home />}'), 'the domain root must land on the storefront and the company homepage must remain directly accessible')
const securityReviewDoc = read('../security/PRODUCTION_SECURITY_REVIEW.md')
assert.ok(securityReviewDoc.includes('Manual dashboard action still required') && securityReviewDoc.includes('leaked-password protection disabled'), 'security review must clearly disclose Supabase dashboard-only hardening still pending')
console.log('AeRifvX storefront default and retained company homepage navigation checks passed.')


// Client-rendering and IDOR regression guards.
function listSourceFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const fullPath = new URL(entry.name + (entry.isDirectory() ? '/' : ''), directory)
    return entry.isDirectory() ? listSourceFiles(fullPath) : [fullPath]
  })
}
const clientSourceText = listSourceFiles(new URL('../src/', import.meta.url))
  .filter(path => /\.(?:js|jsx|ts|tsx)$/.test(path.pathname))
  .map(path => fs.readFileSync(path, 'utf8')).join('\n')
assert.ok(!clientSourceText.includes('dangerouslySetInnerHTML') && !clientSourceText.includes('new Function(') && !/\beval\s*\(/.test(clientSourceText), 'client code must not introduce raw HTML injection or dynamic code evaluation sinks')
assert.ok(orderFunction.includes('.eq("guest_token_hash", tokenHash)') && orderFunction.includes('delivery_status === "delivered"'), 'guest order lookups and file release must require the order-specific secret and delivered state')
assert.ok(orderFunction.includes('file.owner_type === "developer"') && orderFunction.includes('file.merchant_id === order.merchant_id'), 'order file access must preserve developer/merchant ownership boundaries')
assert.ok(merchantFunction.includes('.eq("guest_token_hash",tokenHash)') && merchantFunction.includes('file.merchant_id===o.merchant_id'), 'merchant storefront order/file access must be bound to the order token and matching merchant')
assert.ok(orderFunction.includes('createSignedUrl(file.storage_path, 600') && merchantFunction.includes('createSignedUrl(file.storage_path,600'), 'project downloads must use short-lived signed URLs rather than public object paths')
console.log('AeRifvX client injection and order/file IDOR regression guards passed.')
