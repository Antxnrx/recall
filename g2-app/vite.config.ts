import { defineConfig } from 'vite'

// Top-level await in main.ts needs an ES2022 target. Relative base so the
// packaged .ehpk loads assets from its own folder.
export default defineConfig({
  base: './',
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
  server: { host: true, port: 5173 },
})
