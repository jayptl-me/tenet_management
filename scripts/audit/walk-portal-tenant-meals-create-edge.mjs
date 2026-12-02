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
async function submit(page) {
  await page.mouse.move(450, 800);
  await page.mouse.wheel(0, 500);
  await page.waitForTimeout(800);
  const rect = await page.locator('flt-semantics').evaluateAll((xs) => {
    const n = xs.find((x) => (x.textContent || '').trim() === 'Submit feedback');
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  if (!rect) throw new Error('Submit feedback control not found');
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
}
const post = /\/api\/v1\/meals\/feedback$/;
const loadingSetup = async (c) => {
  await c.route(post, async (r) => {
    if (r.request().method() !== 'POST') return r.continue();
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
let shots = await captureBothModes(
  browser,
  state,
  '/tenant/meals',
  'portal-tenant-meals-create-loading',
  loadingSetup,
  async (p) => {
    await submit(p);
    await p.waitForTimeout(700);
  },
);
check(
  result,
  'tenant-meals-create-loading-visible',
  !shots.lightText.includes('Submit feedback') &&
    !shots.lightText.includes('Feedback submitted') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1800),
);
const errorSetup = async (c) => {
  await c.route(post, (r) =>
    r.request().method() === 'POST'
      ? r.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, error: { message: 'forced feedback failure' } }),
        })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/meals',
  'portal-tenant-meals-create-error',
  errorSetup,
  async (p) => {
    await submit(p);
    await p.waitForTimeout(1800);
  },
);
check(
  result,
  'tenant-meals-create-error-visible',
  /temporarily unavailable|forced feedback failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 1800),
);
const partialSetup = async (c) => {
  await c.route(/\/api\/v1\/meals\/feedback\/my/, (r) =>
    r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({
        success: false,
        error: { message: 'forced feedback reload failure' },
      }),
    }),
  );
  await c.route(post, (r) =>
    r.request().method() === 'POST'
      ? r.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: {} }),
        })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/tenant/meals',
  'portal-tenant-meals-create-partial',
  partialSetup,
  async (p) => {
    await submit(p);
    await p.waitForTimeout(2400);
  },
);
check(
  result,
  'tenant-meals-create-partial-visible',
  shots.lightText.includes('Feedback submitted') &&
    /temporarily unavailable|forced feedback reload failure|500|unable/i.test(shots.lightText),
  shots.lightText.slice(0, 2200),
);
await finishPortal(browser, result, 'portalTenantMealsCreateEdgeWalk');
