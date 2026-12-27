#!/usr/bin/env node
import {
  adminPage,
  captureBoth,
  finishSpine,
  spineResult,
  loginToken,
  apiData,
  API,
} from './spine-lib.mjs';
const MISSING = '6b0f00000000000000000986';
const result = spineResult();
const check = (n, ok, notes = '') => {
  ok ? result.passed++ : (result.failed++, result.notes.push(`${n}: ${notes}`));
};
const textOf = (p) =>
  p
    .locator('body')
    .innerText()
    .catch(() => '');
const token = await loginToken();
let floors = await apiData(token, 'floors');
let emptyFloor = floors.find((f) => f.label === 'Edge Empty Floor 20261201');
if (!emptyFloor) {
  const res = await fetch(`${API}/floors`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ floorNumber: 90, label: 'Edge Empty Floor 20261201', totalRooms: 1 }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`fixture floor create HTTP ${res.status}`);
  emptyFloor = body.data;
}
const F = emptyFloor._id || emptyFloor.id;
const { browser, page } = await adminPage();
async function open(id = F, wait = 4300) {
  await page.goto(`http://localhost:3000/floors/${id}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
// empty rooms relation is explicit on a floor with capacity but no room records
await open(F);
let text = await textOf(page);
check(
  'floors-detail-empty-visible',
  text.includes('Edge Empty Floor 20261201') && text.includes('No rooms on this floor yet'),
  text.slice(0, 1900),
);
await captureBoth(page, 'home-admin-floors-detail-empty');
// delayed main read never becomes a false missing-floor state
await page.route(`**/api/v1/floors/${F}`, async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(F, 1400);
text = await textOf(page);
check(
  'floors-detail-loading-visible',
  !text.includes('reports no floor') && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'home-admin-floors-detail-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// forced main read failure is exact
await page.route(`**/api/v1/floors/${F}`, (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced floor detail failure' } }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'floors-detail-error-visible',
  text.includes('forced floor detail failure'),
  text.slice(0, 1300),
);
await captureBoth(page, 'home-admin-floors-detail-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// audit failure is exact while the floor shell remains visible
await page.route(`**/api/v1/audit-logs?resource=floor&resourceId=${F}*`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced floor audit failure' } }),
  }),
);
await open();
text = await textOf(page);
check(
  'floors-detail-partial-visible',
  text.includes('forced floor audit failure') && text.includes('Edge Empty Floor 20261201'),
  text.slice(0, 2200),
);
await captureBoth(page, 'home-admin-floors-detail-partial');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// missing id is safe
await open(MISSING);
text = await textOf(page);
check(
  'floors-detail-impossible-safe',
  /floor could not be found|reports no floor|floor not found|not found/i.test(text) &&
    !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'home-admin-floors-detail-impossible');
await finishSpine(browser, result, 'floorsDetailEdgeWalk');
