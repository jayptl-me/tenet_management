#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  captureBothModes,
  finishPortal,
  portalLoginState,
} from './portal-edge-lib.mjs';

const API = 'http://localhost:8000/api/v1';
async function login() {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  return res.data?.accessToken;
}
async function visitorId() {
  const token = await login();
  const res = await fetch(`${API}/visitors/my`, {
    headers: { authorization: `Bearer ${token}` },
  }).then((r) => r.json());
  const row = (res.data ?? [])[0];
  return row?._id ?? row?.id;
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
const id = await visitorId();
check(result, 'visitor-status-server-fixture', !!id, 'no visitor fixture');

let shots = await captureBothModes(
  browser,
  state,
  '/visitor/status',
  'portal-visitor-status-detail-empty',
);
check(
  result,
  'visitor-status-detail-empty-visible',
  shots.lightText.includes('Load') &&
    shots.darkText.includes('Load') &&
    !shots.lightText.includes('DIGITAL VISITOR PASS'),
  shots.lightText.slice(0, 1200),
);

if (id) {
  const route = new RegExp(`/api/v1/visitors/${id}(?:\\?|$)`);
  const loadingSetup = async (c) => {
    await c.route(route, async (r) => {
      await new Promise((x) => setTimeout(x, 30000));
      await r.abort();
    });
  };
  shots = await captureBothModes(
    browser,
    state,
    `/visitor/status?id=${id}`,
    'portal-visitor-status-detail-loading',
    loadingSetup,
  );
  check(
    result,
    'visitor-status-detail-loading-without-pass-or-error',
    !shots.lightText.includes('DIGITAL VISITOR PASS') &&
      !shots.lightText.includes('Something went wrong') &&
      !shots.darkText.includes('DIGITAL VISITOR PASS'),
    shots.lightText.slice(0, 1200),
  );

  const errorSetup = async (c) => {
    await c.route(route, (r) =>
      json(r, 500, { success: false, error: { message: 'forced visitor status failure' } }),
    );
  };
  shots = await captureBothModes(
    browser,
    state,
    `/visitor/status?id=${id}`,
    'portal-visitor-status-detail-error',
    errorSetup,
  );
  check(
    result,
    'visitor-status-detail-error-visible',
    /forced visitor status failure|temporarily unavailable|500|unable/i.test(shots.lightText) &&
      !shots.lightText.includes('DIGITAL VISITOR PASS') &&
      /forced visitor status failure|temporarily unavailable|500|unable/i.test(shots.darkText),
    shots.lightText.slice(0, 1600),
  );
}

shots = await captureBothModes(
  browser,
  state,
  '/visitor/status?id=000000000000000000000000',
  'portal-visitor-status-detail-impossible',
);
check(
  result,
  'visitor-status-detail-impossible-not-found',
  /no visitor found|not found|not exist|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('DIGITAL VISITOR PASS') &&
    /no visitor found|not found|not exist|unable/i.test(shots.darkText),
  shots.lightText.slice(0, 1600),
);
await finishPortal(browser, result, 'portalVisitorStatusDetailEdgeWalk');
