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
const passwordRoute = /\/api\/v1\/auth\/password(?:\?|$)/;

async function fillPasswordForm(page) {
  const fields = [
    [250, 353, 'password123'],
    [250, 413, 'Newpass123!'],
    [250, 474, 'Newpass123!'],
  ];
  for (const [x, y, value] of fields) {
    await page.mouse.click(x, y);
    await page.waitForTimeout(180);
    await page.keyboard.type(value, { delay: 8 });
  }
  await page.mouse.click(450, 532);
  await page.waitForTimeout(1300);
}

const successSetup = async (c) => {
  await c.route(passwordRoute, (r) =>
    r.request().method() === 'PUT'
      ? json(r, 200, {
          success: true,
          data: { message: 'Password changed successfully.' },
        })
      : r.continue(),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/guardian/profile',
  'portal-guardian-profile-edit-success',
  successSetup,
  fillPasswordForm,
);
check(
  result,
  'guardian-profile-edit-success-visible',
  /password changed|welcome back|sign in/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);

const errorSetup = async (c) => {
  await c.route(passwordRoute, (r) =>
    r.request().method() === 'PUT'
      ? json(r, 500, {
          success: false,
          error: { message: 'forced password failure' },
        })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/guardian/profile',
  'portal-guardian-profile-edit-error',
  errorSetup,
  fillPasswordForm,
);
check(
  result,
  'guardian-profile-edit-error-visible',
  /temporarily unavailable|forced password failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);

const loadingSetup = async (c) => {
  await c.route(passwordRoute, async (r) => {
    if (r.request().method() !== 'PUT') return r.continue();
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/guardian/profile',
  'portal-guardian-profile-edit-loading',
  loadingSetup,
  fillPasswordForm,
);
check(
  result,
  'guardian-profile-edit-loading-visible',
  !shots.lightText.includes('Update password'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalGuardianProfileEditEdgeWalk');
