import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against a running stack (docker compose up -d --build --wait), never against
 * the public demo: they create demo shoppers and demo orders.
 *
 *   E2E_BASE_URL  where the stack listens (default http://localhost)
 *   PW_CHANNEL    an installed browser instead of Playwright's own Chromium, e.g. "chrome"
 */
const baseURL = process.env.E2E_BASE_URL || 'http://localhost';
const channel = process.env.PW_CHANNEL || undefined;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  // Files run in parallel, the tests of one file in order.
  workers: 2,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [[isCI ? 'github' : 'list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL,
    channel,
    // The interface follows the browser language until the visitor picks one.
    locale: 'ru-RU',
    timezoneId: 'UTC',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
});
