import { defineConfig } from '@playwright/test'
const baseURL = process.env.CUTOFF_TEST_URL ?? 'http://localhost:4186'
export default defineConfig({
  testDir: './tests/browser',
  timeout: 90000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  expect: { timeout: 8000 },
  reporter: 'list',
  use: {
    baseURL,
    channel: process.env.CUTOFF_BROWSER ?? (process.platform === 'win32' ? 'chrome' : undefined),
    viewport: { width: 1440, height: 900 },
    locale: 'en-GB',
    timezoneId: 'Asia/Kolkata',
    colorScheme: 'light',
    actionTimeout: 8000,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
  },
  webServer: process.env.CUTOFF_TEST_URL
    ? undefined
    : {
        command: 'node --import tsx scripts/test-server.ts',
        url: baseURL + '/v1/ready',
        timeout: 60000,
        reuseExistingServer: false,
        stdout: 'pipe',
        stderr: 'pipe',
      },
})
