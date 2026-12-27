#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  openPortal,
  capturePortal,
  semantics,
  finishPortal,
  PORTAL,
} from './portal-edge-lib.mjs';

const result = portalResult();
const browser = await chromium.launch({ headless: true });

async function guardianLoginState() {
  const context = await browser.newContext({
    viewport: { width: 900, height: 900 },
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7500);
  await page.mouse.click(535, 590);
  await page.waitForTimeout(500);
  await page.mouse.click(445, 542);
  await page.waitForURL('**/#/guardian', { timeout: 25000 });
  await page.waitForTimeout(1500);
  const state = await context.storageState();
  await context.close();
  return state;
}

const state = await guardianLoginState();
for (const mode of ['light', 'dark']) {
  const { context, page } = await openPortal(browser, state, mode, '/guardian/attendance');
  await page.waitForTimeout(2500);
  const text = await semantics(page);
  check(
    result,
    `guardian-deep-link-attendance-${mode}`,
    page.url().includes('#/guardian/attendance') &&
      text.includes('All') &&
      text.includes('Present') &&
      text.includes('December 2026'),
    `${page.url()} ${text.slice(0, 1200)}`,
  );
  await capturePortal(page, 'portal-guardian-deep-link-attendance-success', mode);
  await context.close();
}
await finishPortal(browser, result, 'portalGuardianDeepLinkEdgeWalk');
