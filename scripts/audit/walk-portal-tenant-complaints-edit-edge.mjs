#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  captureBothModes,
  finishPortal,
} from './portal-edge-lib.mjs';
const id = '6b0f14676451557b52b3e4a7',
  path = `/tenant/complaints/${id}`;
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
async function addPhoto(page) {
  await page.mouse.click(810, 492);
  await page.waitForTimeout(1200);
  await page.click('input[aria-label*="Photo URL"]');
  await page.keyboard.type('https://example.com/complaint-edge-proof.jpg', { delay: 10 });
  await page.mouse.click(450, 542);
}
const loadingSetup = async (c) => {
  await c.route(`**/api/v1/complaints/${id}/photos`, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
let shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-complaints-edit-loading',
  loadingSetup,
  async (p) => {
    await addPhoto(p);
    await p.waitForTimeout(700);
  },
);
check(
  result,
  'tenant-complaints-edit-loading-visible',
  !shots.lightText.includes('Photo attached successfully') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(`**/api/v1/complaints/${id}/photos`, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced photo attach failure' } }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-complaints-edit-error',
  errorSetup,
  async (p) => {
    await addPhoto(p);
    await p.waitForTimeout(1800);
  },
);
check(
  result,
  'tenant-complaints-edit-error-visible',
  /temporarily unavailable|forced photo attach failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);
const partialSetup = async (c) => {
  let n = 0;
  await c.route(`**/api/v1/complaints/${id}`, (r) =>
    r.request().method() === 'GET'
      ? n++ === 0
        ? r.continue()
        : r.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({
              success: false,
              error: { message: 'forced detail reload failure' },
            }),
          })
      : r.continue(),
  );
  await c.route(`**/api/v1/complaints/${id}/photos`, (r) =>
    r.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: {} }),
    }),
  );
};
shots = await captureBothModes(
  browser,
  state,
  path,
  'portal-tenant-complaints-edit-partial',
  partialSetup,
  async (p) => {
    await addPhoto(p);
    await p.waitForTimeout(2400);
  },
);
check(
  result,
  'tenant-complaints-edit-partial-visible',
  shots.lightText.includes('Photo attached successfully') &&
    /temporarily unavailable|forced detail reload failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 2200),
);
await finishPortal(browser, result, 'portalTenantComplaintsEditEdgeWalk');
