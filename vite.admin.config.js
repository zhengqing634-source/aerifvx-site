import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))

// Dedicated entry: only the developer admin, merchant portal and merchant admin login
// are reachable/imported by this APK. The public website build remains unchanged.
export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [react()],
  build: {
    outDir: 'dist-admin',
    emptyOutDir: true,
    target: 'es2018',
    cssCodeSplit: true,
    rolldownOptions: {
      input: { index: path.resolve(root, 'admin-mobile.html') }
    },
    chunkSizeWarningLimit: 900
  }
})
