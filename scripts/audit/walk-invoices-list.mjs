#!/usr/bin/env node
/* Walk invoice ledger list states on the running local admin app, light and dark. */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
const WEB = process.env.WEB_BASE_URL ?? 'http://localhost:3000';
const OUT = process.env.CAPTURE_DIR ?? 'docs/audit/captures/2026-12-01';
mkdirSync(OUT, { recursive: true });
const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@pgmanagement.local';
const adminPassword = process.env.ADMIN_PASSWORD ?? 'Admin@123456';

async function loginToken() {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`login: HTTP ${res.status}`);
  return body.data.accessToken;
}
async function shot(page, name, mode) {
  await page.evaluate((m) => {
    document.documentElement.setAttribute('data-mode', m);
    localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode: m }));
  }, mode);
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${name}-${mode}.png`, fullPage: false });
}
async function captureBoth(page, name) {
  await shot(page, name, 'light');
  await shot(page, name, 'dark');
}

await loginToken();
const result = { attempted: true, passed: 0, failed: 0, notes: [] };
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(10000);
await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
await page.fill('input#email', adminEmail);
await page.fill('input#password', adminPassword);
await page.click('button[type="submit"]');
await page.waitForURL(/dashboard/, { timeout: 15000 });

// Loading: hold the real ledger response and capture the table before data arrives.
let holdList = true;
await page.route('**/api/v1/invoices?**', async (route) => {
  if (route.request().method() === 'GET' && holdList) {
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 1800));
    await route.fulfill({ response });
    return;
  }
  await route.continue();
});
await page.goto(`${WEB}/invoices`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(500);
await captureBoth(page, 'money-admin-invoices-list-loading');
holdList = false;
await page.waitForTimeout(2200);

// Success: rows, server counts and actions are visible.
let text = (await page.locator('body').textContent()) ?? '';
if (/Collected/i.test(text) && /Generate Invoice/i.test(text) && /INV-/i.test(text))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoices-list-success');

// Partial/filtered: a shared URL lands on the filtered set and survives reload.
await page.goto(`${WEB}/invoices?status=paid&month=2026-06`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1700);
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1400);
text = (await page.locator('body').textContent()) ?? '';
const paidFiltered =
  page.url().includes('status=paid') &&
  page.url().includes('month=2026-06') &&
  /paid/i.test(text) &&
  !/pending verification/i.test(text);
if (paidFiltered) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoices-list-partial-filtered');

// Empty: a search that matches nothing explains the empty set and keeps the URL state.
await page.goto(`${WEB}/invoices?search=no-such-audit-person-20261201`, {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(1800);
text = (await page.locator('body').textContent()) ?? '';
if (/No invoice in this view/i.test(text) && page.url().includes('no-such-audit-person-20261201'))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoices-list-empty-search');

// Impossible filter: an unknown method reads as no filter instead of a false empty ledger.
await page.goto(`${WEB}/invoices?month=bogus`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').textContent()) ?? '';
if (/INV-/i.test(text) && !/No invoices yet/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoices-list-impossible-filter');

// Error: the server failure is visible as an error, not as an empty ledger.
await page.unroute('**/api/v1/invoices?**').catch(() => {});
const errorPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await errorPage.route('**/api/v1/invoices?**', async (route) => {
  if (route.request().method() !== 'GET') return route.continue();
  await route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({
      success: false,
      error: { message: 'Invoice ledger failed in audit proof' },
    }),
  });
});
await errorPage.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
await errorPage.fill('input#email', adminEmail);
await errorPage.fill('input#password', adminPassword);
await errorPage.click('button[type="submit"]');
await errorPage.waitForURL(/dashboard/, { timeout: 15000 });
await errorPage.goto(`${WEB}/invoices`, { waitUntil: 'domcontentloaded' });
await errorPage
  .getByText(/Invoice ledger failed in audit proof/i)
  .waitFor({ timeout: 10000 })
  .catch(() => {});
text = (await errorPage.locator('body').textContent()) ?? '';
if (/Invoice ledger failed in audit proof/i.test(text) && !/No invoices yet/i.test(text))
  result.passed += 1;
else result.failed += 1;
await captureBoth(errorPage, 'money-admin-invoices-list-error');

console.log(JSON.stringify({ ok: result.failed === 0, invoicesListWalk: result }, null, 2));
await browser.close();
if (result.failed > 0) process.exit(1);
