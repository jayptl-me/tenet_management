#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, loginToken, spineResult } from './spine-lib.mjs';
const V = '6b0eff636451557b52b3e434';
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
  await page.goto(`http://localhost:3000/visitors/${V}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function cancel() {
  await page.getByRole('button', { name: /^Cancel$/i }).click();
}
// forced cancellation error
await open();
await page.route(`**/api/v1/visitors/${V}/cancel`, (r) =>
  r.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'forced visitor cancel failure' } }),
  }),
);
await cancel();
await page.waitForTimeout(2800);
let text = await textOf(page);
check(
  'visitor-cancel-error-visible',
  text.includes('forced visitor cancel failure'),
  text.slice(0, 1200),
);
await captureBoth(page, 'people-admin-visitors-cancel-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
// pending cancellation write; abort it before it can mutate
await open();
await page.route(`**/api/v1/visitors/${V}/cancel`, async (r) => {
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await cancel();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'visitor-cancel-loading-visible',
  /Cancel/.test(text) && !/Application error/.test(text),
  text.slice(0, 900),
);
await captureBoth(page, 'people-admin-visitors-cancel-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
// real reversible cancellation success
await open();
await cancel();
await page.waitForTimeout(4200);
text = await textOf(page);
check(
  'visitor-cancel-success-reread',
  /will not happen|cancelled/i.test(text) && /Re-approve/.test(text),
  text.slice(0, 1500),
);
await captureBoth(page, 'people-admin-visitors-cancel-success');
// impossible repeat: cancelled pass no longer offers cancel
await open();
text = await textOf(page);
const cancelCount = await page.getByRole('button', { name: /^Cancel$/i }).count();
check(
  'visitor-cancel-impossible-repeat-safe',
  cancelCount === 0 && /Re-approve/.test(text),
  `cancelCount=${cancelCount}\n${text.slice(0, 1000)}`,
);
await captureBoth(page, 'people-admin-visitors-cancel-impossible');
// restore the reversible fixture to expected after proof
try {
  const token = await loginToken();
  await fetch(`http://localhost:8000/api/v1/visitors/${V}/approve`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: '{}',
  });
} catch {}
await finishSpine(browser, result, 'visitorsCancelEdgeWalk');
