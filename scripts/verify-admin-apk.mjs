import fs from 'node:fs'
import assert from 'node:assert/strict'

const read = path => fs.readFileSync(new URL(path, import.meta.url), 'utf8')
const entry = read('../src/admin-mobile/main.jsx')
const config = JSON.parse(read('../capacitor.admin.config.json'))
const html = read('../admin-mobile.html')
const workflow = read('../.github/workflows/android-apk.yml')
const pkg = JSON.parse(read('../package.json'))

// Vite preserves the source HTML basename. Capacitor requires the generated
// web root to expose index.html, so normalize only the isolated dist output.
const generatedAdminHtml = new URL('../dist-admin/admin-mobile.html', import.meta.url)
const generatedAdminIndex = new URL('../dist-admin/index.html', import.meta.url)
if (fs.existsSync(generatedAdminHtml) && !fs.existsSync(generatedAdminIndex)) {
  fs.renameSync(generatedAdminHtml, generatedAdminIndex)
}

assert.equal(config.appId, 'com.aerifvx.admin', 'admin APK must have its own Android application ID')
assert.equal(config.appName, 'AeRifvX管理中心', 'admin APK must have a dedicated app name')
assert.equal(config.webDir, 'dist-admin', 'admin APK must use an isolated web output directory')
assert.equal(config.server?.hostname, 'aerifvx-site.pages.dev', 'native WebView must use the verified Turnstile hostname')
assert.ok(!config.server?.url, 'admin APK must continue serving its bundled local assets')
assert.equal(config.plugins?.CapacitorUpdater?.autoUpdate, false, 'OTA must remain disabled')
assert.match(html, /src\/admin-mobile\/main\.jsx/, 'admin APK must use its dedicated HTML entry')
const fontStylesheetHref = html.match(/href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)"/)?.[1]
assert.ok(fontStylesheetHref, 'admin APK must load the same Google Fonts stylesheet as the desktop website')
const fontStylesheetUrl = new URL(fontStylesheetHref)
assert.equal(fontStylesheetUrl.protocol, 'https:', 'Google Fonts stylesheet must use HTTPS')
assert.equal(fontStylesheetUrl.hostname, 'fonts.googleapis.com', 'Google Fonts stylesheet must use the exact trusted host')
assert.equal(fontStylesheetUrl.pathname, '/css2', 'Google Fonts stylesheet must use the CSS2 endpoint')
assert.ok(html.includes('family=Sora:') && html.includes('family=Manrope:') && html.includes('family=Noto+Sans+SC'), 'admin APK must preserve the desktop typography families')
assert.match(html, /Content-Security-Policy/, 'admin APK must retain the desktop resource security policy')
assert.match(entry, /from '\.\.\/pages\/GameStoreAdmin'/, 'developer administrator page must be included')
assert.match(entry, /from '\.\.\/pages\/MerchantPortal'/, 'merchant onboarding and management portal must be included')
assert.match(entry, /from '\.\.\/pages\/MerchantAdminLogin'/, 'merchant administrator login must be included')
assert.doesNotMatch(entry, /pages\/(Home|Shop|Crypto|Web4)/, 'unrelated public site and project pages must not be imported')
assert.match(entry, /from '\.\.\/pages\/GameStore'/, 'unchanged desktop storefront must be included')
assert.match(entry, /from '\.\.\/pages\/StoreDownloads'/, 'store download center must be included because the shared storefront links to it')
assert.match(entry, /from '\.\.\/pages\/MerchantStorefront'/, 'merchant public storefront must be available for the merchant portal preview link')
assert.match(entry, /from '\.\.\/pages\/BuyerAccount'/, 'store buyer account route must remain functional')
assert.match(entry, /from '\.\.\/pages\/BuyerPasswordRecovery'/, 'store buyer recovery route must remain functional')
assert.match(entry, /path="\/game-store"/, 'storefront route must exist')
assert.match(entry, /path="\/game-store-downloads"/, 'store download route must exist')
assert.match(entry, /path="\/merchant\/:slug"/, 'merchant storefront preview route must exist')
assert.match(entry, /path="\/buyer-account"/, 'buyer account route must exist for storefront navigation')
assert.match(entry, /path="\/buyer-password-recovery"/, 'buyer recovery route must exist for storefront navigation')
assert.match(entry, /path="\/game-store-admin"/, 'developer admin route must exist')
assert.match(entry, /className="page-enter"/, 'admin routes must use the same page transition wrapper as the desktop website')
assert.match(entry, /<main>\s*<AdminRouteShell \/>\s*<\/main>/, 'admin routes must use the same outer main landmark as the desktop website')
assert.match(entry, /<SiteLegalNotice \/>/, 'admin routes must place the legal notice in the shared desktop shell')
assert.match(entry, /path="\/game-store-merchant"/, 'merchant onboarding route must exist')
assert.match(entry, /path="\/merchant-admin"/, 'merchant administrator login route must exist')
assert.doesNotMatch(entry, /AdminPageFrame|admin-apk-subnav|AdminHub|admin-apk-hub|admin-apk-card|admin\.css/, 'admin pages must not receive a redesigned mobile shell or UI wrappers')
assert.match(entry, /path="\/" element={<Navigate to="\/game-store" replace \/>}/, 'APK launch must open the unchanged desktop storefront page')
assert.doesNotMatch(entry, /admin-mobile\/admin\.css|admin-mobile\/performance\.css/, 'APK must not load custom mobile visual styles')
assert.doesNotMatch(entry, /arx-browser-lite|arx-browser-quark/, 'APK must not activate performance modes that alter desktop visual effects')
assert.ok(entry.includes('<GameStore />'), 'storefront must render the unchanged desktop page component')
assert.ok(entry.includes('<GameStoreAdmin />'), 'developer admin must render the unchanged desktop page component')
assert.ok(entry.includes('<MerchantPortal />'), 'merchant portal must render the unchanged desktop page component')
assert.ok(entry.includes('<MerchantAdminLogin />'), 'merchant login must render the unchanged desktop page component')
const adminPerformance = read('../src/admin-mobile/performance.css')
assert.match(html, /<body>/, 'APK HTML must use the ordinary shared page body')
assert.doesNotMatch(adminPerformance, /(^|\n)\s*[^/*\s][^{]*\{/, 'APK performance stylesheet must not contain visual CSS rules')
assert.match(entry, /<GameStoreAdmin \/>/, 'APK must reuse the exact desktop developer admin component')
assert.match(entry, /<MerchantPortal \/>/, 'APK must reuse the exact desktop merchant portal component')
assert.match(entry, /<MerchantAdminLogin \/>/, 'APK must reuse the exact desktop merchant login component')
const captcha = read('../src/components/TurnstileCaptcha.jsx')
const captchaEdge = read('../supabase/functions/aerifvx-captcha/index.ts')
assert.match(captcha, /PROOF_TTL_MS\s*=\s*120000/, 'CAPTCHA proof expiry must be handled on the client')
assert.match(captcha, /action:\s*'aerifvx_auth'/, 'Turnstile must bind a server-verified action')
assert.match(captcha, /'expired-callback'/, 'expired Turnstile tokens must be reset')
assert.match(captcha, /'timeout-callback'/, 'timed-out Turnstile challenges must be reset')
assert.match(captcha, /exchangeInFlightRef/, 'duplicate Turnstile callbacks must not race')
assert.match(captchaEdge, /AbortController/, 'server-side Turnstile verification must have a timeout')
assert.match(captchaEdge, /idempotency_key/, 'Turnstile Siteverify must support safe idempotency')
assert.match(captchaEdge, /verifiedHostname/, 'server must validate Turnstile hostname')
assert.match(captchaEdge, /verifiedAction/, 'server must validate Turnstile action')
assert.equal(pkg.scripts['build:admin-apk'], 'vite build --config vite.admin.config.js && node scripts/verify-admin-apk.mjs')
assert.match(workflow, /npm run build:admin-apk/, 'APK workflow must use the isolated admin build')
assert.match(workflow, /capacitor\.admin\.config\.json/, 'APK workflow must use the isolated Capacitor app config')
assert.match(workflow, /com\.aerifvx\.admin/, 'APK workflow must verify the dedicated package identity')
assert.doesNotMatch(workflow, /npm run build\s*$/m, 'APK workflow must not build the full public website')
assert.match(workflow, /workflow_dispatch:/, 'APK build must remain manual only')

// The Android WebView uses https://localhost. Keep this exact origin allowlisted
// for every Edge Function used by the isolated admin app, without widening CORS.
for (const path of [
  '../supabase/functions/aerifvx-captcha/index.ts',
  '../supabase/functions/developer-auth/index.ts',
  '../supabase/functions/merchant-auth/index.ts',
  '../supabase/functions/merchant-login/index.ts',
  '../supabase/functions/merchant-portal/index.ts',
  '../supabase/functions/store-admin/index.ts'
]) {
  assert.ok(read(path).includes('https://localhost'), path + ' must allow the Android WebView origin')
}

const outDir = new URL('../dist-admin/', import.meta.url)
if (fs.existsSync(outDir)) {
  const files = []
  const walk = dir => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = new URL(item.name + (item.isDirectory() ? '/' : ''), dir)
      if (item.isDirectory()) walk(full)
      else files.push(full)
    }
  }
  walk(outDir)
  const outputPaths = files.map(file => file.pathname)
  for (const forbidden of ['/ppt-studio-ai/', '/manifest.webmanifest', '/sw.js', '/offline.html', '/sitemap.xml', '/robots.txt', '/aerifvx-license-sdk.js', '/aerifvx-wechat-payment.svg']) {
    assert.ok(!outputPaths.some(path => path.includes(forbidden)), 'admin APK output must exclude unrelated public asset: ' + forbidden)
  }
  assert.ok(files.some(file => file.pathname.endsWith('/index.html')), 'admin build must contain the Capacitor index.html entry')
  assert.ok(files.some(file => file.pathname.endsWith('.js')), 'admin build must contain JavaScript')
}
console.log('APK scope checks passed: unchanged storefront + developer admin + merchant portal/onboarding + merchant admin login.')
