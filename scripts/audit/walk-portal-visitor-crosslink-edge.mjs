#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  capturePortal,
  finishPortal,
  openPortal,
  portalLoginState,
  semantics,
} from './portal-edge-lib.mjs';

const API = 'http://localhost:8000/api/v1';
async function realVisitorId() {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  const token = login.data?.accessToken;
  const rows = await fetch(`${API}/visitors/my`, {
    headers: { authorization: `Bearer ${token}` },
  }).then((r) => r.json());
  const row = (rows.data ?? [])[0];
  return row?._id ?? row?.id;
}
async function rail(page, point) {
  await page.mouse.click(point[0], point[1]);
  await page.waitForTimeout(2400);
}

async function clickLabel(page, label) {
  const wanted = label.trim().toLowerCase();
  const box = await page.locator('flt-semantics').evaluateAll((xs, wantedText) => {
    const nodes = [...xs];
    let matches = nodes.filter(
      (x) =>
        (x.getAttribute('aria-label') || '').trim().toLowerCase() === wantedText ||
        (x.textContent || '').trim().toLowerCase() === wantedText,
    );
    if (!matches.length) {
      matches = nodes.filter((x) =>
        (x.textContent || '').trim().toLowerCase().startsWith(`${wantedText}\n`),
      );
    }
    matches.sort((a, b) => {
      const ar = a.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      return ar.width * ar.height - br.width * br.height;
    });
    const r = matches[0]?.getBoundingClientRect();
    return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null;
  }, wanted);
  if (!box) throw new Error(`${label} not found`);
  await page.mouse.click(box.x, box.y);
}

const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const id = await realVisitorId();
check(result, 'visitor-crosslink-server-fixture', !!id, 'no visitor fixture');

const modes = { light: {}, dark: {} };
for (const mode of ['light', 'dark']) {
  const { context, page } = await openPortal(browser, state, mode, '/visitor');
  await rail(page, [44, 150]);
  modes[mode].register = {
    url: page.url(),
    text: await semantics(page),
    shot: await capturePortal(page, 'portal-visitor-crosslink-register', mode),
  };
  await rail(page, [44, 215]);
  modes[mode].status = {
    url: page.url(),
    text: await semantics(page),
    shot: await capturePortal(page, 'portal-visitor-crosslink-status', mode),
  };
  await rail(page, [44, 85]);
  modes[mode].home = {
    url: page.url(),
    text: await semantics(page),
    shot: await capturePortal(page, 'portal-visitor-crosslink-home', mode),
  };
  if (id) {
    await page.goto(`http://localhost:8080/#/visitor/status?id=${id}`);
    await page.waitForTimeout(4200);
    await clickLabel(page, 'All visitors');
    await page.waitForTimeout(2600);
    modes[mode].allVisitors = {
      url: page.url(),
      text: await semantics(page),
      shot: await capturePortal(page, 'portal-visitor-crosslink-all-visitors', mode),
    };
    await page.goto(`http://localhost:8080/#/visitor/status?id=${id}`);
    await page.waitForTimeout(4200);
    await clickLabel(page, 'Register another visitor');
    await page.waitForTimeout(2600);
    modes[mode].registerAnother = {
      url: page.url(),
      text: await semantics(page),
      shot: await capturePortal(page, 'portal-visitor-crosslink-register-another', mode),
    };
  }
  await context.close();
}
function both(key, urlPart, marker) {
  return ['light', 'dark'].every(
    (mode) => modes[mode][key]?.url.includes(urlPart) && modes[mode][key]?.text.includes(marker),
  );
}
check(
  result,
  'visitor-crosslink-home-to-register',
  both('register', '/visitor/register', 'Register visitor'),
  JSON.stringify({ light: modes.light.register?.url, dark: modes.dark.register?.url }),
);
check(
  result,
  'visitor-crosslink-register-to-status',
  both('status', '/visitor/status', 'Visitor Pass & Status'),
  JSON.stringify({ light: modes.light.status?.url, dark: modes.dark.status?.url }),
);
check(
  result,
  'visitor-crosslink-status-to-home',
  both('home', '/visitor', 'My visitors'),
  JSON.stringify({ light: modes.light.home?.url, dark: modes.dark.home?.url }),
);
if (id) {
  check(
    result,
    'visitor-status-all-visitors-crosslink',
    both('allVisitors', '#/visitor', 'My visitors'),
    JSON.stringify({ light: modes.light.allVisitors?.url, dark: modes.dark.allVisitors?.url }),
  );
  check(
    result,
    'visitor-status-register-another-crosslink',
    both('registerAnother', '/visitor/register', 'Register visitor'),
    JSON.stringify({
      light: modes.light.registerAnother?.url,
      dark: modes.dark.registerAnother?.url,
    }),
  );
}
await finishPortal(browser, result, 'portalVisitorCrosslinkEdgeWalk');
