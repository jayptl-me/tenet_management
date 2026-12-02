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
const id = '6b0ef7a96451557b52b3e3c5';
async function viewReceipt(page) {
  await page
    .locator('flt-semantics[role="button"]', { hasText: 'View receipt' })
    .first()
    .click({ force: true });
  await page.waitForTimeout(700);
}
let shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-payments-crosslink-success',
  null,
  viewReceipt,
);
check(
  result,
  'tenant-payment-receipt-success',
  /Payment receipt|Receipt|INV-202612-006/i.test(shots.lightText) && shots.darkText.length > 0,
  shots.lightText.slice(0, 2000),
);
const loadingSetup = async (c) => {
  await c.route(`**/api/v1/payments/${id}/receipt`, async (r) => {
    await new Promise((x) => setTimeout(x, 12000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-payments-crosslink-loading',
  loadingSetup,
  viewReceipt,
);
check(
  result,
  'tenant-payment-receipt-loading',
  shots.lightText.includes('Loading receipt') ||
    shots.lightText.includes('Fetching your verified payment details'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(`**/api/v1/payments/${id}/receipt`, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced receipt failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-payments-crosslink-error',
  errorSetup,
  async (page) => {
    await viewReceipt(page);
    await page.waitForTimeout(1800);
  },
);
check(
  result,
  'tenant-payment-receipt-error',
  /temporarily unavailable|forced receipt failure|could not be loaded|unable/i.test(
    shots.lightText,
  ),
  shots.lightText.slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantPaymentsCrosslinkEdgeWalk');
