#!/usr/bin/env node
import { API, adminPage, captureBoth, finishSpine, loginToken, spineResult } from './spine-lib.mjs';

const ROOM = '6b0ee20236b9fb7376debe45';
const FLOOR = '6b0ee20236b9fb7376debe42';
const result = spineResult();
const check = (name, ok, notes = '') => {
  if (ok) result.passed++;
  else {
    result.failed++;
    result.notes.push(`${name}: ${notes}`);
  }
};
const bodyText = (page) =>
  page
    .locator('body')
    .innerText()
    .catch(() => '');
const token = await loginToken();
async function createAsset(name, extra = {}) {
  const res = await fetch(`${API}/assets`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({
      name,
      category: 'other',
      location: 'Edge proof storage',
      quantity: 1,
      lowStockThreshold: 0,
      status: 'available',
      ...extra,
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`asset fixture: HTTP ${res.status}`);
  return body.data?._id ?? body.data?.id;
}
const stamp = Date.now();
const retireId = await createAsset(`Edge Retire Asset ${stamp}`);
const linkedId = await createAsset(`Edge Linked Asset ${stamp}`, { roomId: ROOM, floorId: FLOOR });
const floorOnlyId = await createAsset(`Edge Floor Asset ${stamp}`, { floorId: FLOOR });
const retireName = `Edge Retire Asset ${stamp}`;
const { browser, page } = await adminPage();

// Retire loading: the soft-delete write is held before it reaches the server.
await page.goto(`http://localhost:3000/assets/${retireId}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2800);
await page.getByRole('button', { name: /^Retire$/i }).click();
await page.waitForTimeout(700);
await page.route('**/api/v1/assets/*', async (route) => {
  if (route.request().method() === 'DELETE') {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'late loading probe failure' } }),
    });
  } else await route.continue();
});
await page.getByRole('button', { name: /^Retire it$/i }).click();
await page.waitForTimeout(900);
let text = await bodyText(page);
check('asset-retire-loading-visible', /Retire this asset|Retire it/.test(text), text.slice(0, 600));
await captureBoth(page, 'money-admin-assets-retire-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Retire error: failure is explicit and the record remains available.
const retireErrorId = await createAsset(`Edge Retire Error ${stamp}`);
await page.goto(`http://localhost:3000/assets/${retireErrorId}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2800);
await page.getByRole('button', { name: /^Retire$/i }).click();
await page.waitForTimeout(700);
await page.route('**/api/v1/assets/*', (route) => {
  if (route.request().method() === 'DELETE') {
    return route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced asset retire failure' } }),
    });
  }
  return route.continue();
});
await page.getByRole('button', { name: /^Retire it$/i }).click();
await page.waitForTimeout(3200);
text = await bodyText(page);
check(
  'asset-retire-error-visible',
  text.includes('forced asset retire failure'),
  text.slice(0, 800),
);
await captureBoth(page, 'money-admin-assets-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Real retire success: soft-delete keeps the record and the server-read banner proves retired.
await page.goto(`http://localhost:3000/assets/${retireErrorId}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2800);
await page.getByRole('button', { name: /^Retire$/i }).click();
await page.waitForTimeout(700);
await page.getByRole('button', { name: /^Retire it$/i }).click();
await page.waitForTimeout(4200);
text = await bodyText(page);
check(
  'asset-retire-success-real-write',
  /The server now reports/.test(text) && /retired/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'money-admin-assets-retire-success');

// Impossible repeated retire: a retired row must not offer the destructive action again.
await page.goto(`http://localhost:3000/assets?search=${encodeURIComponent(retireName)}`, {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(3200);
const retiredRow = page.locator('tr', { hasText: retireName }).first();
const retiredDeleteCount = await retiredRow
  .getByLabel('Delete')
  .count()
  .catch(() => 0);
text = await bodyText(page);
check(
  'asset-retire-impossible-no-control',
  retiredDeleteCount === 0 && text.includes(retireName),
  `deleteCount=${retiredDeleteCount}\n${text.slice(0, 800)}`,
);
await captureBoth(page, 'money-admin-assets-retire-impossible');

// Cross-link empty: an unassigned asset truthfully says there is no place link.
await page.goto('http://localhost:3000/assets/6b0efc8c6451557b52b3e40d', {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(2800);
text = await bodyText(page);
check(
  'asset-crosslink-empty-unassigned',
  /neither a room nor a floor|attached to neither/i.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'money-admin-assets-crosslink-empty');

// Cross-link success: open the room link of a room-linked asset.
await page.goto(`http://localhost:3000/assets/${linkedId}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2800);
text = await bodyText(page);
check('asset-crosslink-success-links', /Room R01|Ground Floor/.test(text), text.slice(0, 900));
await captureBoth(page, 'money-admin-assets-crosslink-success');
const roomLink = page.locator('a[href^="/rooms/"]').first();
if (await roomLink.isVisible().catch(() => false)) {
  await roomLink.click();
  await page.waitForTimeout(2800);
}
text = await bodyText(page);
check(
  'asset-crosslink-room-target',
  page.url().includes(`/rooms/${ROOM}`) && /Room|R01/.test(text),
  `${page.url()}\n${text.slice(0, 600)}`,
);
await captureBoth(page, 'money-admin-assets-crosslink-room-success');

// Partial cross-link shape: floor linked, room absent.
await page.goto(`http://localhost:3000/assets/${floorOnlyId}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2800);
text = await bodyText(page);
check(
  'asset-crosslink-partial-floor-only',
  /Ground Floor/.test(text) && !/Room R01/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'money-admin-assets-crosslink-partial');
await finishSpine(browser, result, 'assetsRetireCrosslinkEdgeWalk');
