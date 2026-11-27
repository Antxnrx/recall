import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// Served by the backend at /app/ (see backend/src/app.ts). In dev, /api is proxied to the backend.
export default defineConfig({
  base: '/app/',
  plugins: [react()],
  server: {
    port: 5174,
    host: true,
    proxy: { '/api': 'http://localhost:3000' },
  },
  test: { environment: 'node' },
})
