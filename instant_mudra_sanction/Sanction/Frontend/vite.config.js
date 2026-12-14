import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const rootLogoFallbackPlugin = () => ({
  name: 'root-logo-fallback',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = req.url ? req.url.split('?')[0] : ''
      if (
        url === '/friendly-salary-logo.png' ||
        url === '/assets/friendly-salary-logo.png' ||
        url === '/logo.png' ||
        url === '/favicon.png'
      ) {
        const target = url === '/favicon.png' ? 'public/favicon.png' : 'public/friendly-salary-logo.png'
        const file = path.resolve(__dirname, target)
        if (fs.existsSync(file)) {
          res.setHeader('Content-Type', 'image/png')
          fs.createReadStream(file).pipe(res)
          return
        }
      }
      next()
    })
  },
  configurePreviewServer(server) {
    server.middlewares.use((req, res, next) => {
      const url = req.url ? req.url.split('?')[0] : ''
      if (
        url === '/friendly-salary-logo.png' ||
        url === '/assets/friendly-salary-logo.png' ||
        url === '/logo.png' ||
        url === '/favicon.png'
      ) {
        const target = url === '/favicon.png' ? 'public/favicon.png' : 'public/friendly-salary-logo.png'
        const file = path.resolve(__dirname, target)
        if (fs.existsSync(file)) {
          res.setHeader('Content-Type', 'image/png')
          fs.createReadStream(file).pipe(res)
          return
        }
      }
      next()
    })
  }
})

// https://vite.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [react(), tailwindcss(), rootLogoFallbackPlugin()],
  server: {
    port: 3000,
    open: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
        secure: false
      },
      '/customer_documents': {
        target: 'http://localhost:5001',
        changeOrigin: true,
        secure: false,
        headers: {
          'x-client-key': 'FriendlySalarySecureClient2026!'
        }
      },
      '/loan-action': {
        target: 'http://localhost:5001',
        changeOrigin: true,
        secure: false
      }
    }
  }
})
