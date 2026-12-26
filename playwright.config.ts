import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/browser',
  workers: 1,
  timeout: 180_000,
  expect: { timeout: 10_000 },
  use: {
    browserName: 'chromium',
    baseURL: 'http://127.0.0.1:4217',
    channel: 'chromium',
    launchOptions: { args: ['--disable-webgl'] },
  },
  webServer: {
    command: 'npx vite build --outDir node_modules/.cache/turborace-browser && npm run preview -- --outDir node_modules/.cache/turborace-browser --host 127.0.0.1 --port 4217 --strictPort --bypass-lock',
    env: {
      VITE_SUPABASE_URL: 'https://turborace-fixture.invalid',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_fixture',
    },
    wait: { stdout: /Local:.*4217/ },
  },
})
