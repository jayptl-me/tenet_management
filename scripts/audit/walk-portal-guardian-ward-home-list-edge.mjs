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

const emptySetup = async (c) => {
  await c.route(wardRoute, (r) =>
    r.request().method() === 'GET'
      ? json(r, 404, { success: false, error: { message: 'No ward linked' } })
      : r.continue(),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/guardian',
  'portal-guardian-ward-home-list-empty',
  emptySetup,
);
check(
  result,
  'guardian-ward-home-empty-visible',
  shots.lightText.includes('No ward linked to this account') &&
    shots.darkText.includes('No ward linked to this account'),
  shots.lightText.slice(0, 1800),
);

const loadingSetup = async (c) => {
  await c.route(wardRoute, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/guardian',
  'portal-guardian-ward-home-list-loading',
  loadingSetup,
);
check(
  result,
  'guardian-ward-home-loading-visible',
  !shots.lightText.includes('No ward linked to this account') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1800),
);

const errorSetup = async (c) => {
  await c.route(wardRoute, (r) =>
    r.request().method() === 'GET'
      ? json(r, 500, { success: false, error: { message: 'forced ward failure' } })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/guardian',
  'portal-guardian-ward-home-list-error',
  errorSetup,
);
check(
  result,
  'guardian-ward-home-error-visible',
  /temporarily unavailable|forced ward failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No ward linked to this account'),
  shots.lightText.slice(0, 1800),
);

await finishPortal(browser, result, 'portalGuardianWardHomeListEdgeWalk');
