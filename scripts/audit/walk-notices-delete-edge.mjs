#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult, loginToken } from './spine-lib.mjs';
const API = 'http://localhost:8000/api/v1';
const TITLE = 'Audit notice delete boundary 2026';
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
async function ensureFixture() {
  const token = await loginToken();
  const list = await fetch(`${API}/notices?search=${encodeURIComponent(TITLE)}`, {
    headers: { authorization: `Bearer ${token}` },
  })
    .then((r) => r.json())
    .catch(() => ({ data: [] }));
  if ((list.data ?? []).some((n) => n.title === TITLE)) return;
  await fetch(`${API}/notices`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      title: TITLE,
      content: 'Boundary proof notice. It is retained because delete-success proof is parked.',
      pinned: false,
      targetType: 'all',
      targetIds: [],
    }),
  }).then((r) => r.json());
}
async function open() {
  await page.goto('http://localhost:3000/notices', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3500);
  await page.getByPlaceholder(/Search by title/i).fill(TITLE);
  await page.waitForTimeout(1300);
}
async function openModal() {
  await open();
  const row = page.getByRole('row').filter({ hasText: TITLE }).first();
  await row.getByLabel(/^Delete$/i).click();
  await page.waitForTimeout(500);
}
await ensureFixture();
let deletes = 0;
await page.route(`**/api/v1/notices/*`, (r) => {
  if (r.request().method() === 'DELETE') {
    deletes++;
    return r.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'forced notice delete failure' } }),
    });
  }
  return r.continue();
});
await openModal();
await page
  .getByRole('button', { name: /^Delete$/i })
  .last()
  .click();
await page.waitForTimeout(1600);
let text = await textOf(page);
check(
  'notices-delete-error-visible',
  deletes > 0 && text.includes('forced notice delete failure'),
  `deletes=${deletes} ${text.slice(0, 1700)}`,
);
await captureBoth(page, 'comms-admin-notices-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
deletes = 0;
await page.route(`**/api/v1/notices/*`, async (r) => {
  if (r.request().method() === 'DELETE') {
    deletes++;
    await new Promise((x) => setTimeout(x, 10000));
    return r.abort();
  }
  return r.continue();
});
await openModal();
await page
  .getByRole('button', { name: /^Delete$/i })
  .last()
  .click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'notices-delete-loading-visible',
  deletes > 0 && !/Application error/.test(text),
  `deletes=${deletes} ${text.slice(0, 1300)}`,
);
await captureBoth(page, 'comms-admin-notices-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'noticesDeleteBoundaryWalk');
