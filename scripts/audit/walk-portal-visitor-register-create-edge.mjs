#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  captureBothModes,
  finishPortal,
  portalLoginState,
} from './portal-edge-lib.mjs';

const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
function json(route, status, body) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}
const createRoute = /\/api\/v1\/visitors$/;

async function fillAndSubmit(page, phone = '9876501234') {
  await page.mouse.click(495, 136);
  await page.keyboard.type('Aarav Sharma', { delay: 6 });
  await page.mouse.click(495, 196);
  await page.keyboard.type(phone, { delay: 6 });
  await page.mouse.click(495, 256);
  await page.keyboard.type('Family visit', { delay: 6 });
  await page.mouse.click(790, 376);
  await page.waitForTimeout(1100);
}

const errorSetup = async (c) => {
  await c.route(createRoute, (r) =>
    r.request().method() === 'POST'
      ? json(r, 500, {
          success: false,
          error: { message: 'forced visitor create failure' },
        })
      : r.continue(),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/visitor/register',
  'portal-visitor-register-create-error',
  errorSetup,
  (page) => fillAndSubmit(page),
);
check(
  result,
  'visitor-register-create-error-visible',
  /temporarily unavailable|forced visitor create failure|500|unable/i.test(shots.lightText) &&
    /temporarily unavailable|forced visitor create failure|500|unable/i.test(shots.darkText),
  shots.lightText.slice(0, 1800),
);

const loadingSetup = async (c) => {
  await c.route(createRoute, async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/visitor/register',
  'portal-visitor-register-create-loading',
  loadingSetup,
  (page) => fillAndSubmit(page),
);
check(
  result,
  'visitor-register-create-loading-visible',
  shots.lightText.includes('Saving…') && shots.darkText.includes('Saving…'),
  shots.lightText.slice(0, 1800),
);

shots = await captureBothModes(
  browser,
  state,
  '/visitor/register',
  'portal-visitor-register-create-impossible',
  undefined,
  (page) => fillAndSubmit(page, '123'),
);
check(
  result,
  'visitor-register-create-impossible-validation',
  shots.lightText.includes('Valid phone required') &&
    shots.darkText.includes('Valid phone required'),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalVisitorRegisterCreateEdgeWalk');
