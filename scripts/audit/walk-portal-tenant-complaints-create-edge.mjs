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
async function submitForm(page) {
  await page.mouse.click(812, 850);
  await page.waitForTimeout(1800);
  await page.click('input[aria-label="Issue Title"]');
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Bathroom tap leaking', { delay: 18 });
  await page.click('textarea[aria-label="Description"]');
  await page.keyboard.type('The bathroom tap leaks through the night and the floor stays wet.', {
    delay: 18,
  });
  await page.mouse.click(554, 844);
}
const loadingSetup = async (c) => {
  await c.route('**/api/v1/complaints', (r) =>
    r.request().method() === 'POST'
      ? new Promise((x) => setTimeout(() => r.abort(), 30000))
      : r.continue(),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/complaints',
  'portal-tenant-complaints-create-loading',
  loadingSetup,
  async (p) => {
    await submitForm(p);
    await p.waitForTimeout(700);
  },
);
check(
  result,
  'tenant-complaints-create-loading-visible',
  !shots.lightText.includes('Complaint submitted successfully') &&
    !/temporarily unavailable|forced complaint create failure|Application error/i.test(
      shots.lightText,
    ),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route('**/api/v1/complaints', (r) =>
    r.request().method() === 'POST'
      ? r.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({
            success: false,
            error: { message: 'forced complaint create failure' },
          }),
        })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/complaints',
  'portal-tenant-complaints-create-error',
  errorSetup,
  async (p) => {
    await submitForm(p);
    await p.waitForTimeout(1800);
  },
);
check(
  result,
  'tenant-complaints-create-error-visible',
  /temporarily unavailable|forced complaint create failure|500|unable/i.test(shots.lightText) &&
    shots.lightText.includes('Raise an Issue'),
  shots.lightText.slice(0, 1800),
);
const partialSetup = async (c) => {
  let n = 0;
  await c.route('**/api/v1/complaints/my*', (r) => {
    n++;
    return n === 1
      ? r.continue()
      : r.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, error: { message: 'forced reload failure' } }),
        });
  });
  await c.route('**/api/v1/complaints', (r) =>
    r.request().method() === 'POST'
      ? r.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: { _id: 'edgepartialcomplaint' } }),
        })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/complaints',
  'portal-tenant-complaints-create-partial',
  partialSetup,
  async (p) => {
    await submitForm(p);
    await p.waitForTimeout(2400);
  },
);
check(
  result,
  'tenant-complaints-create-partial-visible',
  shots.lightText.includes('Complaint submitted successfully') &&
    /temporarily unavailable|forced reload failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 2200),
);
await finishPortal(browser, result, 'portalTenantComplaintsCreateEdgeWalk');
