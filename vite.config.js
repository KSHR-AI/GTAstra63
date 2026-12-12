import { defineConfig } from 'vite'
import { offlineBuild } from './build/offline.js'

const port = 5173
const preview = process.env[`NITESHIFT_PORT_${port}_URL`] || process.env.NITESHIFT_PREVIEW_URL_TEMPLATE

export default defineConfig({
  base: './',
  plugins: [offlineBuild()],
  build: { modulePreload: { polyfill: false } },
  server: {
    port,
    // Trust only this task's preview host and keep Vite's defaults everywhere else.
    allowedHosts: preview ? [new URL(preview).hostname.replace('{port}', String(port))] : [],
  },
})
