import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Hash only the fixed code, never the changing asset names. The HTML and
// Cloudflare response policy must allow the same exact script.
const warmStore = String.raw`if (/^#?\/?(?:game-store\/?)?$/.test(location.hash.split('?')[0])) {
  for (const path of document.currentScript.dataset.store.split(' ')) {
    const hint = document.createElement('link')
    hint.dataset.axHint = ''
    hint.crossOrigin = 'anonymous'
    hint.href = './' + path
    if (path.endsWith('.css')) {
      hint.rel = 'preload'
      hint.as = 'style'
    } else hint.rel = 'modulepreload'
    document.head.appendChild(hint)
  }
}`

function storefrontHints(bundle, html) {
  const digest = createHash('sha256').update(warmStore).digest('base64')
  const policy = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8')
  if (![html, policy].every(source => source.includes("'sha256-" + digest + "'"))) {
    throw new Error('Storefront preload script and CSP do not match')
  }
  const assets = new Set()
  function visit(chunk) {
    if (!chunk || chunk.type !== 'chunk' || chunk.isEntry || assets.has(chunk.fileName)) return
    if (html.includes('"./' + chunk.fileName + '"')) return
    assets.add(chunk.fileName)
    for (const css of chunk.viteMetadata?.importedCss || []) assets.add(css)
    for (const file of chunk.imports) visit(bundle[file])
  }
  visit(Object.values(bundle).find(chunk => chunk.type === 'chunk' && chunk.name === 'GameStore'))
  if (!assets.size || [...assets].some(file => !/^assets\/[\w-]+\.(js|css)$/.test(file))) {
    throw new Error('Missing or invalid storefront assets')
  }
  return `<script data-store="${[...assets].join(' ')}">${warmStore}</script>`
}

// AeRifvX 官方网站构建配置
// base 使用相对路径，保证导出后可在任意静态目录 / 子路径下运行
export default defineConfig({
  base: './',
  plugins: [react(), {
    name: 'paint-connection-before-app-css',
    apply: 'build',
    buildStart() {
      // The preview reuses the inline scene without starting the app or its APIs.
      const source = readFileSync(new URL('./index.html', import.meta.url), 'utf8')
      const start = source.indexOf('<style>')
      const end = source.indexOf('<script', start)
      if (start < 0 || end < start) this.error('Missing connection preview markup')
      const artwork = source.slice(start, end)
      this.emitFile({
        type: 'asset', fileName: 'loading.html',
        source: `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="robots" content="noindex">
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
          <title>AeRifvX · 加载动画预览</title></head><body>
          ${artwork.replace('若连接时间过长，可切换访问入口', '动画预览 · 选择入口进入商城')}<script src="./reconnect.js"></script></body></html>`
      })
    },
    writeBundle({ dir }, bundle) {
      // A missing file may resolve to the SPA shell during a Pages rollout.
      // Never apply a year-long immutable rule to unrecognized URLs.
      const base = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8')
      const used = base.split(/\r?\n/).filter(line => line.startsWith('/')).length
      const rules = Object.keys(bundle)
        .filter(file => /^assets\/[\w-]+-[\w-]{8,}\.(js|css|woff2?|svg|png|webp)$/.test(file))
        .sort()
        .slice(0, Math.max(0, 100 - used))
        .map(file => '/' + file + '\n  Cache-Control: public, max-age=31536000, immutable\n')
      writeFileSync(resolve(dir, '_headers'), base.trimEnd() + '\n\n' + rules.join(''))
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        if (!html.includes('id="ax-dawn"')) return html
        // Start fetching CSS in the head, but let the inline artwork paint first.
        const styles = []
        const document = html.replace(/<link rel="stylesheet"[^>]*>/g, tag => {
          styles.push(tag)
          return tag.replace('rel="stylesheet"', 'rel="preload" as="style"')
        })
        return document
          .replace('</head>', storefrontHints(bundle, document) + '</head>')
          .replace('<div id="root">', styles.join('') + '<div id="root">')
      }
    }
  }],
  build: {
    target: 'es2018',
    cssCodeSplit: true,
    // These small components are shared by the two storefronts. Keep account,
    // admin and other routes out of the default storefront graph.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{
            name: 'store-shared',
            test: /[\\/]src[\\/](?:components[\\/](?:OrderProgress|QuickPaymentModal|ShopAccessGate|StoreThemeToggle)\.jsx|hooks[\\/](?:useStoreInteractionEffects|useDialogFocus)\.js|services[\\/]storeOrigin\.js|styles[\\/](?:feedback|theme-transition|store|motion)\.css)$/,
            includeDependenciesRecursively: false
          }]
        }
      }
    },
    chunkSizeWarningLimit: 900
  },
  server: {
    host: '0.0.0.0',
    port: 5173
  },
  preview: {
    host: '0.0.0.0',
    port: 4173
  }
})
