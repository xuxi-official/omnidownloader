import { resolve } from 'path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Pure web preview Vite config (used for Antigravity browser UI inspection
 * with MockBridge auto-injected when window.electronAPI is absent).
 */
export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  resolve: {
    alias: {
      '@renderer': resolve(__dirname, 'src/renderer'),
      '@shared': resolve(__dirname, 'src/shared')
    }
  },
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: false
  },
  build: {
    outDir: resolve(__dirname, 'out/web-preview'),
    emptyOutDir: true
  }
})
