import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url))
    }
  },
  server: {
    host: true,
    proxy: {
      '/socket.io': {
        target: process.env.BACKEND_PROXY_TARGET || 'http://localhost:3000',
        ws: true
      },
      '/api': process.env.BACKEND_PROXY_TARGET || 'http://localhost:3000'
    }
  }
})