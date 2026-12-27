#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, loginToken, spineResult } from './spine-lib.mjs';
const A = '6b0f188bde1a9f0078a1e62f';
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
  await page.goto(`http://localhost:3000/attendance/${A}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function submit() {
  await page.getByRole('button', { name: /Save the correction/i }).click();
}
await open();
await page.route(`**/api/v1/attendance/${A}`, (r) =>
  r.request().method() === 'PUT'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced attendance edit failure' },
        }),
      })
    : r.continue(),
);
await submit();
await page.waitForTimeout(2800);
let text = await textOf(page);
check(
  'attendance-edit-error-visible',
  text.includes('forced attendance edit failure'),
  text.slice(0, 1400),
);
await captureBoth(page, 'people-admin-attendance-edit-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open();
await page.route(`**/api/v1/attendance/${A}`, async (r) => {
  if (r.request().method() !== 'PUT') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await submit();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'attendance-edit-loading-safe',
  /Save the correction|Saving/.test(text) && !/Application error/.test(text),
  text.slice(0, 1000),
);
await captureBoth(page, 'people-admin-attendance-edit-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await open();
let puts = 0;
await page.route(`**/api/v1/attendance/${A}`, (r) => {
  if (r.request().method() === 'PUT') puts++;
  return r.continue();
});
await page.getByLabel(/Check-in time/i).fill('18:00');
await page.getByLabel(/Check-out time/i).fill('08:00');
await submit();
await page.waitForTimeout(1600);
text = await textOf(page);
check(
  'attendance-edit-impossible-blocked',
  text.includes('Check-out must be after check-in') && puts === 0,
  `puts=${puts}\n${text.slice(0, 1500)}`,
);
await captureBoth(page, 'people-admin-attendance-edit-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// real reversible correction: add an audit note, verify it on the detail readback, then blank it again through the API
await open();
const note = `Edge correction note ${Date.now()}`;
await page.getByLabel(/^Notes/i).fill(note);
await captureBoth(page, 'people-admin-attendance-edit-filled');
await submit();
await page.waitForTimeout(4300);
text = await textOf(page);
check(
  'attendance-edit-success-reread',
  page.url().includes(`/attendance/${A}`) && text.includes(note),
  `url=${page.url()}\n${text.slice(0, 1800)}`,
);
await captureBoth(page, 'people-admin-attendance-edit-success');
try {
  const token = await loginToken();
  const cur = await (
    await fetch(`http://localhost:8000/api/v1/attendance/${A}`, {
      headers: { authorization: `Bearer ${token}` },
    })
  ).json();
  const d = cur.data;
  await fetch(`http://localhost:8000/api/v1/attendance/${A}`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      date: String(d.date).slice(0, 10),
      status: d.status,
      checkInTime: d.checkInTime ? new Date(d.checkInTime).toTimeString().slice(0, 5) : undefined,
      checkOutTime: d.checkOutTime
        ? new Date(d.checkOutTime).toTimeString().slice(0, 5)
        : undefined,
      notes: '',
    }),
  });
} catch {}
await finishSpine(browser, result, 'attendanceEditEdgeWalk');
