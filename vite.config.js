import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // base '/' (et non './') — chemins absolus dans index.html
  // sinon Express ne retrouve pas les assets depuis /restaurants, /login, etc.
  base: '/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    // Proxy dev local : redirige /api et /uploads vers Express
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
      '/socket.io': {
        target: 'ws://localhost:4000',
        changeOrigin: true,
        ws: true,
      },
    },
  },
})
