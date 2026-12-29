import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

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
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!html.includes('id="ax-dawn"')) return html
        // Start fetching CSS in the head, but let the inline artwork paint first.
        const styles = []
        const document = html.replace(/<link rel="stylesheet"[^>]*>/g, tag => {
          styles.push(tag)
          return tag.replace('rel="stylesheet"', 'rel="preload" as="style"')
        })
        return document.replace('<div id="root">', styles.join('') + '<div id="root">')
      }
    }
  }],
  build: {
    target: 'es2018',
    cssCodeSplit: true,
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
