#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult } from './spine-lib.mjs';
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
async function open(wait = 2800) {
  await page.goto('http://localhost:3000/washing-machines/new', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(wait);
}
async function fillValid() {
  await page.getByRole('button', { name: /^Floor$/i }).click();
  await page.getByRole('option').first().click();
  await page.getByLabel(/^Machine Number$/i).fill(String(80 + Math.floor(Math.random() * 15)));
  await page.getByLabel(/^Label \(optional\)$/i).fill('Audit edge machine');
}
await page.route('**/api/v1/washing-machines', (r) =>
  r.request().method() === 'POST'
    ? r.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: { message: 'forced washing create failure' },
        }),
      })
    : r.continue(),
);
await open();
await fillValid();
await page.getByRole('button', { name: /Save Machine/i }).click();
await page.waitForTimeout(1500);
let text = await textOf(page);
check(
  'washing-create-error-visible',
  text.includes('forced washing create failure') && page.url().includes('/washing-machines/new'),
  text.slice(0, 1700),
);
await captureBoth(page, 'home-admin-washing-machines-create-error');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await page.route('**/api/v1/washing-machines', async (r) => {
  if (r.request().method() !== 'POST') return r.continue();
  await new Promise((x) => setTimeout(x, 10000));
  await r.abort();
});
await open();
await fillValid();
await page.getByRole('button', { name: /Save Machine/i }).click();
await page.waitForTimeout(1000);
text = await textOf(page);
check(
  'washing-create-loading-visible',
  page.url().includes('/washing-machines/new') && !/Application error/.test(text),
  `${page.url()} ${text.slice(0, 1000)}`,
);
await captureBoth(page, 'home-admin-washing-machines-create-loading');
await page.waitForTimeout(10500);
await page.unrouteAll({ behavior: 'ignoreErrors' });
let posts = 0;
await page.route('**/api/v1/washing-machines', (r) => {
  if (r.request().method() === 'POST') posts++;
  return r.continue();
});
await open();
await page.getByLabel(/^Machine Number$/i).fill('91');
await page.getByRole('button', { name: /Save Machine/i }).click();
await page.waitForTimeout(1100);
text = await textOf(page);
check(
  'washing-create-impossible-blocked',
  posts === 0 && text.includes('Floor is required'),
  `posts=${posts} ${text.slice(0, 1400)}`,
);
await captureBoth(page, 'home-admin-washing-machines-create-impossible');
await page.unrouteAll({ behavior: 'ignoreErrors' });
await finishSpine(browser, result, 'washingMachinesCreateEdgeWalk');
