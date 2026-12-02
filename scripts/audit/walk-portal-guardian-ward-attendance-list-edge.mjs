#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  captureBothModes,
  finishPortal,
  PORTAL,
} from './portal-edge-lib.mjs';

const result = portalResult();
const browser = await chromium.launch({ headless: true });

async function guardianLoginState() {
  const context = await browser.newContext({
    viewport: { width: 900, height: 900 },
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7500);
  await page.mouse.click(535, 590);
  await page.waitForTimeout(500);
  await page.mouse.click(445, 542);
  await page.waitForURL('**/#/guardian', { timeout: 25000 });
  await page.waitForTimeout(1500);
  const state = await context.storageState();
  await context.close();
  return state;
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

async function openAttendance(page) {
  await clickLabel(page, 'Ward Attendance');
  await page.waitForTimeout(5200);
}

const state = await guardianLoginState();
function json(route, status, body) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}
const attendanceRoute = /\/api\/v1\/guardians\/me\/ward\/attendance(?:\?|$)/;

const emptySetup = async (c) => {
  await c.route(attendanceRoute, (r) =>
    r.request().method() === 'GET' ? json(r, 200, { success: true, data: [] }) : r.continue(),
  );
};
let shots = await captureBothModes(
  browser,
  state,
  '/guardian/attendance',
  'portal-guardian-ward-attendance-list-empty',
  emptySetup,
);
check(
  result,
  'guardian-ward-attendance-empty-visible',
  shots.lightText.includes('No attendance records') &&
    shots.darkText.includes('No attendance records'),
  shots.lightText.slice(0, 1800),
);

const loadingSetup = async (c) => {
  await c.route(attendanceRoute, async (r) => {
    await new Promise((x) => setTimeout(x, 30000));
    await r.abort();
  });
};
shots = await captureBothModes(
  browser,
  state,
  '/guardian/attendance',
  'portal-guardian-ward-attendance-list-loading',
  loadingSetup,
);
check(
  result,
  'guardian-ward-attendance-loading-visible',
  !shots.lightText.includes('No attendance records') &&
    !shots.lightText.includes('Application error'),
  shots.lightText.slice(0, 1800),
);

const errorSetup = async (c) => {
  await c.route(attendanceRoute, (r) =>
    r.request().method() === 'GET'
      ? json(r, 500, { success: false, error: { message: 'forced ward attendance failure' } })
      : r.continue(),
  );
};
shots = await captureBothModes(
  browser,
  state,
  '/guardian/attendance',
  'portal-guardian-ward-attendance-list-error',
  errorSetup,
);
check(
  result,
  'guardian-ward-attendance-error-visible',
  /temporarily unavailable|forced ward attendance failure|500|unable/i.test(shots.lightText) &&
    !shots.lightText.includes('No attendance records'),
  shots.lightText.slice(0, 1800),
);

await finishPortal(browser, result, 'portalGuardianWardAttendanceListEdgeWalk');
