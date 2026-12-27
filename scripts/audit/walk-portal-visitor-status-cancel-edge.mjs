#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  captureBothModes,
  capturePortal,
  finishPortal,
  openPortal,
  portalLoginState,
  semantics,
} from './portal-edge-lib.mjs';

const API = 'http://localhost:8000/api/v1';
async function api(path, options = {}, token) {
  const res = await fetch(`${API}/${path}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });
  return { status: res.status, body: await res.json() };
}
async function login() {
  const res = await api('auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  });
  return res.body.data?.accessToken;
}
async function createFixture(token, label) {
  const expectedArrival = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const res = await api(
    'visitors',
    {
      method: 'POST',
      body: JSON.stringify({
        visitorName: label,
        visitorPhone: '+919876543210',
        purpose: 'visitor status cancel proof',
        expectedArrival,
      }),
    },
    token,
  );
  return res.body.data?._id ?? res.body.data?.id;
}
function json(route, status, body) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}

const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const token = await login();
check(result, 'visitor-cancel-api-login', !!token, 'tenant login failed');

const cancelledIds = [];
if (token) {
  let successBoth = true;
  const successNotes = [];
  for (const mode of ['light', 'dark']) {
    const id = await createFixture(token, mode === 'light' ? 'Aarav Sharma' : 'Meera Iyer');
    if (!id) {
      successBoth = false;
      successNotes.push(`${mode}: fixture create failed`);
      continue;
    }
    const { context, page } = await openPortal(browser, state, mode, `/visitor/status?id=${id}`);
    await page.mouse.click(205, 529);
    await page.waitForTimeout(3600);
    await capturePortal(page, 'portal-visitor-status-cancel-success', mode);
    const text = await semantics(page);
    if (!(text.includes('This visitor pass is cancelled') && !text.includes('Cancel pass'))) {
      successBoth = false;
      successNotes.push(`${mode}: ${text.slice(0, 1200)}`);
    } else {
      cancelledIds.push(id);
    }
    await context.close();
  }
  check(
    result,
    'visitor-status-cancel-success-real-server',
    successBoth && cancelledIds.length === 2,
    successNotes.join(' | '),
  );
}

const rows = token ? await api('visitors/my', {}, token).then((r) => r.body.data ?? []) : [];
const expected = rows.find((x) => x.status === 'expected');
const expectedId = expected?._id ?? expected?.id;
check(result, 'visitor-cancel-expected-fixture', !!expectedId, 'no expected visitor');

if (expectedId) {
  const cancelRoute = new RegExp(`/api/v1/visitors/${expectedId}/cancel(?:\\?|$)`);
  const errorSetup = async (c) => {
    await c.route(cancelRoute, (r) =>
      json(r, 500, {
        success: false,
        error: { message: 'forced visitor cancel failure' },
      }),
    );
  };
  let shots = await captureBothModes(
    browser,
    state,
    `/visitor/status?id=${expectedId}`,
    'portal-visitor-status-cancel-error',
    errorSetup,
    async (page) => {
      await page.mouse.click(205, 529);
      await page.waitForTimeout(1800);
    },
  );
  check(
    result,
    'visitor-status-cancel-error-visible',
    /forced visitor cancel failure|temporarily unavailable|500|unable/i.test(shots.lightText) &&
      shots.lightText.includes('Cancel pass') &&
      /forced visitor cancel failure|temporarily unavailable|500|unable/i.test(shots.darkText),
    shots.lightText.slice(0, 1600),
  );

  const loadingSetup = async (c) => {
    await c.route(cancelRoute, async (r) => {
      await new Promise((x) => setTimeout(x, 30000));
      await r.abort();
    });
  };
  shots = await captureBothModes(
    browser,
    state,
    `/visitor/status?id=${expectedId}`,
    'portal-visitor-status-cancel-loading',
    loadingSetup,
    async (page) => {
      await page.mouse.click(205, 529);
      await page.waitForTimeout(900);
    },
  );
  check(
    result,
    'visitor-status-cancel-loading-visible',
    shots.lightText.includes('Cancelling...') && shots.darkText.includes('Cancelling...'),
    shots.lightText.slice(0, 1600),
  );
}

const cancelledId = cancelledIds[0] ?? rows.find((x) => x.status === 'cancelled')?._id;
if (cancelledId) {
  const shots = await captureBothModes(
    browser,
    state,
    `/visitor/status?id=${cancelledId}`,
    'portal-visitor-status-cancel-impossible',
  );
  check(
    result,
    'visitor-status-cancel-impossible-control-removed',
    shots.lightText.includes('This visitor pass is cancelled') &&
      !shots.lightText.includes('Cancel pass') &&
      shots.darkText.includes('This visitor pass is cancelled') &&
      !shots.darkText.includes('Cancel pass'),
    shots.lightText.slice(0, 1600),
  );
}
await finishPortal(browser, result, 'portalVisitorStatusCancelEdgeWalk');
