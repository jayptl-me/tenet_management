#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  captureBothModes,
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
function json(route, status, body) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}
const wardRoute = /\/api\/v1\/guardians\/me\/ward(?:\?|$)/;

const loadingSetup = async (c) => {
  await c.route(wardRoute, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
let shots = await captureBothModes(
  browser,
  state,
  '/guardian/profile',
  'portal-guardian-profile-list-loading',
  loadingSetup,
);
check(
  result,
  'guardian-profile-loading-visible',
  !shots.lightText.includes('Application error') && !shots.lightText.includes('Linked ward'),
  shots.lightText.slice(0, 1800),
);

const errorSetup = async (c) => {
  await c.route(wardRoute, (r) =>
    r.request().method() === 'GET'
      ? json(r, 500, {
          success: false,
          error: { message: 'forced guardian profile failure' },
        })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/guardian/profile',
  'portal-guardian-profile-list-error',
  errorSetup,
);
check(
  result,
  'guardian-profile-error-visible',
  /temporarily unavailable|forced guardian profile failure|500|unable/i.test(shots.lightText) &&
    shots.lightText.includes('Rajesh Sharma'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalGuardianProfileListEdgeWalk');
