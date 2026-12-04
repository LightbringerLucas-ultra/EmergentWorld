import { defineConfig } from '@playwright/test'
const port = Number(process.env.TEST_PORT || 4191)
export default defineConfig({
  testDir: 'tests',
  workers: 1,
  outputDir: process.env.TEST_RESULTS || 'test-results',
  timeout: 60000,
  use: {
    ...(process.env.BROWSER_CHANNEL === 'firefox'
      ? { browserName: 'firefox' as const }
      : { channel: process.env.BROWSER_CHANNEL || 'msedge' }),
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: 'http://127.0.0.1:' + port,
  },
})
