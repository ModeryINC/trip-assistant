import { defineConfig, devices } from '@playwright/test';
import process from 'node:process';

const port = 4173;

/** E2E runs against the production build (vite preview): no dev-only overlays, real bundling. */
export default defineConfig({
  testDir: './e2e',
  testIgnore: 'integration/**', // needs the real backend: playwright.integration.config.ts
  timeout: 30_000,
  expect: { timeout: 5_000 },
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'on-first-retry',
    headless: true,
    locale: 'pl-PL', // the app follows the browser language; the suites assert Polish labels
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `npm run build-only && npm run preview -- --port ${port} --strictPort`,
    env: { VITE_DEV_COMPONENTS: 'true' },
    port,
    reuseExistingServer: !process.env.CI,
  },
});
