import { defineConfig, devices } from '@playwright/test';
import process from 'node:process';

const port = 4174;
const apiPort = Number(process.env.E2E_API_PORT ?? 8000);

/**
 * Integration e2e: the production build (vite preview, /api proxied) against the real
 * FastAPI backend on :8000 (E2E_API_PORT overrides). The backend reads DATABASE_URL and JWT_SECRET from the
 * environment (CI: Postgres service; locally any database migrated with alembic).
 */
export default defineConfig({
  testDir: './e2e/integration',
  timeout: 30_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${port}`, headless: true, locale: 'pl-PL' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command:
        'uv run --project ../backend python -m uvicorn app.main:create_app --factory --app-dir ../backend --port ' +
        apiPort,
      url: `http://localhost:${apiPort}/api/health`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `npm run build-only && npm run preview -- --port ${port} --strictPort`,
      port,
      env: { API_PROXY_TARGET: `http://localhost:${apiPort}` },
      reuseExistingServer: !process.env.CI,
    },
  ],
});
