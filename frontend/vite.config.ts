import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In development the website runs on :5173 and forwards every "/api" request to
// the Python backend on :8000, so the browser never needs CORS.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://localhost:8000', changeOrigin: true },
    },
  },
})
