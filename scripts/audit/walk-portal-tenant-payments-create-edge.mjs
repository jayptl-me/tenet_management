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
const path = '/tenant/payments';
async function scrollForm(page) {
  await page.mouse.move(500, 500);
  await page.mouse.wheel(0, 620);
  await page.waitForTimeout(600);
}
async function clickSubmit(page) {
  await scrollForm(page);
  await page.mouse.click(500, 530);
  await page.waitForTimeout(500);
}
async function fillUtr(page, text) {
  await scrollForm(page);
  await page.mouse.click(500, 415);
  await page.keyboard.type(text, { delay: 8 });
  await page.waitForTimeout(250);
}
let shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-payments-create-empty',
  null,
  clickSubmit,
);
check(
  result,
  'tenant-payment-create-empty-validation',
  shots.lightText.includes('Enter the 6-22 letter/number UTR') &&
    shots.darkText.includes('Enter the 6-22 letter/number UTR'),
  shots.lightText.slice(0, 1800),
);
const loadingSetup = async (c) => {
  await c.route('**/api/v1/payments/submit-utr', async (r) => {
    await new Promise((x) => setTimeout(x, 12000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-payments-create-loading',
  loadingSetup,
  async (page) => {
    await fillUtr(page, 'UTREDGE001');
    await clickSubmit(page);
  },
);
check(
  result,
  'tenant-payment-create-loading-visible',
  !shots.lightText.includes('Enter the 6-22') &&
    !shots.lightText.includes('server is temporarily unavailable') &&
    shots.light > 10000 &&
    shots.dark > 10000,
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/payments/submit-utr', (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced payment submit failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-payments-create-error',
  errorSetup,
  async (page) => {
    await fillUtr(page, 'UTREDGE002');
    await clickSubmit(page);
    await page.waitForTimeout(1800);
  },
);
check(
  result,
  'tenant-payment-create-error-visible',
  /temporarily unavailable|forced payment submit failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantPaymentsCreateEdgeWalk');
