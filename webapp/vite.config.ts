import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/** This file runs in Node, and the project carries no @types/node; declaring the one thing used is cheaper. */
declare const process: { env: Record<string, string | undefined> }

/** The browser calls `/api/...` on its own origin and Vite proxies it to the showcase service, so there is no CORS. */
const apiTarget = process.env.API_TARGET ?? 'http://127.0.0.1:8080'

/** Unset means localhost, so nothing is exposed by accident; DEV_HOST=true binds every interface. */
const devHost = process.env.DEV_HOST === 'true' ? true : (process.env.DEV_HOST ?? 'localhost')

export default defineConfig({
  plugins: [react()],
  // One page for a local tool: no need to split it.
  build: { chunkSizeWarningLimit: 2000 },
  server: {
    // 5177, to keep clear of other Vite apps on the default ports.
    port: 5177,
    host: devHost,
    proxy: { '/api': { target: apiTarget, changeOrigin: true } },
  },
})
