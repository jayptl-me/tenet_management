#!/usr/bin/env node
/* Capture the guardian portal's populated screens against the pinned build. */
import {
  captureBothModes,
  chromium,
  finishPortal,
  PORTAL,
  portalResult,
} from './portal-edge-lib.mjs';

const sizeTag = process.env.PORTAL_CAPTURE_WIDTH === '390' ? 'phone-' : '';

const routes = [
  ['ward-home', '/guardian'],
  ['ward-attendance', '/guardian/attendance'],
  ['ward-leaves', '/guardian/leaves'],
  ['notices', '/guardian/notices'],
  ['profile', '/guardian/profile'],
];

const browser = await chromium.launch({ headless: true });
const result = portalResult();
async function guardianLoginState() {
  const context = await browser.newContext({
    viewport: { width: Number(process.env.PORTAL_CAPTURE_WIDTH ?? 900), height: 900 },
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7500);
  await page.mouse.click(Number(process.env.PORTAL_CAPTURE_WIDTH ?? 900) / 2, 442);
  await page.keyboard.type('rajesh.sharma@example.com');
  await page.mouse.click(Number(process.env.PORTAL_CAPTURE_WIDTH ?? 900) / 2, 501);
  await page.keyboard.type('password123');
  await page.mouse.click(Number(process.env.PORTAL_CAPTURE_WIDTH ?? 900) / 2, 578);
  await page.waitForURL('**/#/guardian', { timeout: 25000 });
  await page.waitForTimeout(1500);
  const state = await context.storageState();
  await context.close();
  return state;
}

try {
  const state = await guardianLoginState();
  for (const [slug, path] of routes) {
    try {
      await captureBothModes(browser, state, path, `batch-guardian-${sizeTag}${slug}`);
      result.passed += 2;
      console.log(`captured batch-guardian-${slug}`);
    } catch (error) {
      result.failed += 1;
      result.notes.push(`${slug}: ${error instanceof Error ? error.message : String(error)}`);
      console.error(
        `FAILED batch-guardian-${slug}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
} finally {
  await finishPortal(browser, result, 'guardianPortalCapture');
}
