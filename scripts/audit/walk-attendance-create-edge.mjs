#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
const T = '6b0ee20236b9fb7376debe64';
const DATE = '2026-12-03';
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
async function open(wait = 3600) {
  await page.goto(`http://localhost:3000/attendance/new?tenantId=${T}&date=${DATE}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(wait);
}
async function submit() {
  await page.getByRole('button', { name: /Write the record/i }).click();
}
// forced create failure stays exact on the form
await open();
await page.route('**/api/v1/attendance/manual', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced attendance create failure' },
        }),
      })
    : r.continue(),
);
await submit();
await page.waitForTimeout(2800);
let text = await textOf(page);
check(
  'attendance-create-error-visible',
  text.includes('forced attendance create failure'),
  text.slice(0, 1400),
);
await captureBoth(page, 'people-admin-attendance-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// pending create stays in progress and is aborted before mutation
await open();
await page.route('**/api/v1/attendance/manual', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await submit();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'attendance-create-loading-safe',
  /Write the record|Writing/.test(text) && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-attendance-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// impossible time ordering blocks before any POST
await open();
let posts = 0;
await page.route('**/api/v1/attendance/manual', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await page.getByLabel(/Check-in Time/i).fill('18:00');
await page.getByLabel(/Check-out Time/i).fill('08:00');
await submit();
await page.waitForTimeout(1600);
text = await textOf(page);
check(
  'attendance-create-impossible-blocked',
  text.includes('Check-out must be after check-in') && posts === 0,
  `posts=${posts}\n${text.slice(0, 1500)}`,
);
await captureBoth(page, 'people-admin-attendance-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'attendanceCreateEdgeWalk');
