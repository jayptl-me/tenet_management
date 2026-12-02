#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult, loginToken } from './spine-lib.mjs';
const API = 'http://localhost:8000/api/v1';
const FLOOR = '6b0ee20236b9fb7376debe42';
const TITLE = 'Audit notice audience link 2026';
const result = spineResult();
const check = (n, ok, notes = '') => {
  ok ? result.passed++ : (result.failed++, result.notes.push(`${n}: ${notes}`));
};
const textOf = (p) =>
  p
    .locator('body')
    .innerText()
    .catch(() => '');
const { browser, page } = await adminPage();
async function fixture() {
  const token = await loginToken();
  const list = await fetch(`${API}/notices?search=${encodeURIComponent(TITLE)}`, {
    headers: { authorization: `Bearer ${token}` },
  })
    .then((r) => r.json())
    .catch(() => ({ data: [] }));
  const existing = (list.data ?? []).find((n) => n.title === TITLE);
  if (existing) return existing._id;
  const made = await fetch(`${API}/notices`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      title: TITLE,
      content: 'Audience cross-link proof notice retained for audit evidence.',
      pinned: false,
      targetType: 'floor',
      targetIds: [FLOOR],
    }),
  }).then((r) => r.json());
  return made.data?._id;
}
const ID = await fixture();
async function open(wait = 4200) {
  await page.goto(`http://localhost:3000/notices/${ID}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
await page.route('**/api/v1/floors*', async (r) => {
  if (r.request().method() !== 'GET') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open(1700);
let text = await textOf(page);
check(
  'notices-crosslink-loading-visible',
  !text.includes('Audience names could not be loaded') && !/Application error/.test(text),
  text.slice(0, 1500),
);
await captureBoth(page, 'comms-admin-notices-crosslink-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/floors*', (r) =>
  r.request().method() === 'GET'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced audience read failure' },
        }),
      })
    : r.continue(),
);
await open();
text = await textOf(page);
check(
  'notices-crosslink-error-visible',
  text.includes('Audience names could not be loaded') && text.includes(FLOOR),
  text.slice(0, 1800),
);
await captureBoth(page, 'comms-admin-notices-crosslink-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open();
text = await textOf(page);
check(
  'notices-crosslink-success-visible',
  text.includes('floor') && /Ground Floor|Floor 0/.test(text) && !text.includes(FLOOR),
  text.slice(0, 1800),
);
await captureBoth(page, 'comms-admin-notices-crosslink-success');
await finishSpine(browser, result, 'noticesCrosslinkEdgeWalk');
