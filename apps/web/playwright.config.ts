import { defineConfig, devices, type ReporterDescription } from '@playwright/test';

/**
 * Playwright E2E configuration for the Next.js Admin Web Panel.
 *
 * Browsers: both local and CI runs default to chromium so `bun run test:e2e`
 * works out of the box once the browser is installed via
 * `bun run test:e2e:setup`. Override with PLAYWRIGHT_BROWSERS to run multiple
 * engines locally, for example PLAYWRIGHT_BROWSERS=chromium,firefox,webkit.
 */
const BROWSER_PROJECTS = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  { name: 'webkit', use: { ...devices['Desktop Safari'] } },
];

const defaultBrowsers = 'chromium';
const browserList = (process.env.PLAYWRIGHT_BROWSERS?.trim() || defaultBrowsers)
  .split(',')
  .map((name) => name.trim())
  .filter(Boolean);
const enabledBrowsers = new Set(browserList.length > 0 ? browserList : [defaultBrowsers]);

const baseURL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

// The html reporter opens the report server on failure by default, which blocks
// CI and scripted local runs (such as `bun run verify --all`). Always write the
// report without blocking; inspect it afterwards with `bunx playwright show-report`.
const reporters: ReporterDescription[] = [['list'], ['html', { open: 'never' }]];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: reporters,
  use: {
    baseURL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: BROWSER_PROJECTS.filter((project) => enabledBrowsers.has(project.name)),
  webServer: process.env.CI
    ? {
        // `next start` serves the production build of the admin app. The CI
        // job builds it before the suite runs and fails with a clear message
        // when apps/web/.next/BUILD_ID is missing.
        command: 'bun run start',
        url: baseURL,
        reuseExistingServer: false,
        timeout: 180_000,
        stdout: 'pipe',
        stderr: 'pipe',
      }
    : {
        command: 'bun run dev',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 180_000,
        stdout: 'pipe',
        stderr: 'pipe',
      },
});
