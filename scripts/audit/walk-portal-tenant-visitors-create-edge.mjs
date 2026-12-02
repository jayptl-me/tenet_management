#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  captureBothModes,
  finishPortal,
} from './portal-edge-lib.mjs';
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const path = '/visitor/register';
async function submit(page) {
  await page.mouse.click(490, 376);
  await page.waitForTimeout(500);
}
async function fill(page) {
  await page.mouse.click(430, 136);
  await page.keyboard.type('Edge Visitor', { delay: 6 });
  await page.mouse.click(430, 197);
  await page.keyboard.type('9876543210', { delay: 6 });
  await page.mouse.click(430, 258);
  await page.keyboard.type('audit edge visit', { delay: 6 });
  await page.waitForTimeout(150);
}
let shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-visitors-create-empty',
  null,
  submit,
);
check(
  result,
  'tenant-visitor-create-empty-validation',
  shots.lightText.includes('Name required') &&
    shots.lightText.includes('Valid phone required') &&
    shots.lightText.includes('Purpose required'),
  shots.lightText.slice(0, 1800),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/visitors', async (r) => {
    if (r.request().method() === 'POST') {
      await new Promise((x) => setTimeout(x, 12000));
      await r.abort();
    } else await r.continue();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-visitors-create-loading',
  loadingSetup,
  async (page) => {
    await fill(page);
    await submit(page);
  },
);
check(
  result,
  'tenant-visitor-create-loading-visible',
  !shots.lightText.includes('server is temporarily unavailable') &&
    shots.light > 10000 &&
    shots.dark > 10000,
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/visitors', (r) => {
    if (r.request().method() === 'POST')
      return r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced visitor create failure' },
        }),
      });
    return r.continue();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-visitors-create-error',
  errorSetup,
  async (page) => {
    await fill(page);
    await submit(page);
    await page.waitForTimeout(1800);
  },
);
check(
  result,
  'tenant-visitor-create-error-visible',
  /temporarily unavailable|forced visitor create failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantVisitorsCreateEdgeWalk');
