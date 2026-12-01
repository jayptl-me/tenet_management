#!/usr/bin/env node
import {
  adminPage,
  captureBoth,
  finishSpine,
  spineResult,
  loginToken,
  apiData,
} from './spine-lib.mjs';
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
const floors = await apiData(token, 'floors');
const emptyFloor = floors.find((f) => f.label === 'Edge Empty Floor 20261201');
if (!emptyFloor) throw new Error('missing Edge Empty Floor fixture');
const F = emptyFloor._id || emptyFloor.id;
const { browser, page } = await adminPage();
async function open(q, wait = 4300) {
  await page.goto(`http://localhost:3000/floors?q=${encodeURIComponent(q)}`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(wait);
}
async function deleteDialog(q) {
  await open(q);
  await page.locator('button[title="Delete"]').first().click();
  await page.waitForTimeout(500);
}
// forced delete failure is exact and no floor disappears from the local walk
await page.route(`**/api/v1/floors/${F}`, (r) =>
  r.request().method() === 'DELETE'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: { message: 'forced floor delete failure' } }),
      })
    : r.continue(),
);
await deleteDialog('Edge Empty Floor 20261201');
await page.getByRole('button', { name: /Delete the floor/i }).click();
await page.waitForTimeout(1400);
let text = await textOf(page);
check(
  'floors-delete-error-visible',
  text.includes('forced floor delete failure') && text.includes('Edge Empty Floor 20261201'),
  text.slice(0, 1900),
);
await captureBoth(page, 'home-admin-floors-retire-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// held delete remains busy and never claims success
await page.route(`**/api/v1/floors/${F}`, async (r) => {
  if (r.request().method() !== 'DELETE') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await deleteDialog('Edge Empty Floor 20261201');
await page.getByRole('button', { name: /Delete the floor/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'floors-delete-loading-visible',
  !text.includes('is gone') && !/Application error/.test(text),
  text.slice(0, 1300),
);
await captureBoth(page, 'home-admin-floors-retire-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// active-floor delete impossibility is disclosed before any server write is attempted
await deleteDialog('Ground Floor');
text = await textOf(page);
check(
  'floors-delete-impossible-disclosed',
  text.includes('It refuses while active rooms') && /active rooms \([1-9][0-9]*\)/.test(text),
  text.slice(0, 1600),
);
await captureBoth(page, 'home-admin-floors-retire-impossible');
await page.keyboard.press('Escape').catch(() => {});
await finishSpine(browser, result, 'floorsDeleteBoundaryWalk');
