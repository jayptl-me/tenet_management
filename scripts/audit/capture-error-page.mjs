#!/usr/bin/env node
/* Honest light/dark capture of the real segment error boundary. */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const WEB = process.env.WEB_BASE_URL ?? 'http://localhost:3001';
const SHA = process.env.CAPTURE_SHA;
if (!SHA) throw new Error('CAPTURE_SHA is required');
const OUT = process.env.CAPTURE_DIR ?? 'docs/audit/captures/2026-12-03-error-page';
mkdirSync(OUT, { recursive: true });
writeFileSync(
  `${OUT}/BUILD.txt`,
  [
    `sha: ${SHA}`,
    `source_sha: ${SHA}`,
    `built_at: ${new Date().toISOString()}`,
    'surface: admin-width web error boundary',
    `admin_command: exact ${SHA} clean clone, CRASH_CAPTURE=1 bun run start on port 3001`,
    'portal_command: not run; tenant surface is not claimed by this batch',
    'screens: batch-error-page',
    '',
  ].join('\n'),
);

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
try {
  for (const mode of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript((m) => {
      document.documentElement.setAttribute('data-mode', m);
      localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode: m }));
    }, mode);
    const page = await context.newPage();
    const response = await page.goto(`${WEB}/crash-capture`, { waitUntil: 'domcontentloaded' });
    if (!response || response.status() !== 500) {
      throw new Error(`expected real 500 error boundary, got ${response?.status()}`);
    }
    await page.waitForTimeout(1000);
    await page.evaluate((m) => {
      document.documentElement.setAttribute('data-mode', m);
      localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode: m }));
    }, mode);
    const text = await page.locator('body').innerText();
    if (!text.includes('This page could not finish loading.') || !text.includes('Try again')) {
      throw new Error('error boundary copy absent');
    }
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/batch-error-page-${mode}.png`, fullPage: false });
    await context.close();
    console.log(`captured batch-error-page-${mode}`);
  }
} finally {
  await browser.close();
}
