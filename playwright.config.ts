import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  timeout: 60000,
  use: {
    ...(process.env.BROWSER_CHANNEL === 'firefox'
      ? { browserName: 'firefox' as const }
      : { channel: process.env.BROWSER_CHANNEL || 'msedge' }),
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 4191 --strictPort',
    url: 'http://127.0.0.1:4191',
  },
})
