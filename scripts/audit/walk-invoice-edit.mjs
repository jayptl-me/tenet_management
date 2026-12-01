#!/usr/bin/env node
/* Walk payment ledger list states on the running local admin app, light and dark. */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';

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

const token = await loginToken();
async function apiData(path) {
  const res = await fetch(`${API}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return body.data ?? body;
}
const statusRows = async (status) =>
  apiData(`invoices?status=${status}&limit=10`).then((rows) => (Array.isArray(rows) ? rows : []));
let partialRows = await statusRows('partial');
const sentRows = await statusRows('sent');
const paidRows = await statusRows('paid');
const successInvoice = partialRows[0] ?? sentRows[0] ?? paidRows[0];
if (!successInvoice?._id || paidRows.length === 0) throw new Error('need invoice detail fixtures');

// Loading: hold the real invoice edit read.
const target = sentRows[0] ?? partialRows[0];
if (!target?._id || !partialRows[0]?._id || !paidRows[0]?._id)
  throw new Error('need sent, partial and paid invoice fixtures');
await page.route(`**/api/v1/invoices/${target._id}`, async (route) => {
  const response = await route.fetch();
  await new Promise((resolve) => setTimeout(resolve, 1800));
  await route.fulfill({ response });
});
await page.goto(`${WEB}/invoices/${target._id}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(450);
if ((await page.locator('.animate-pulse').count()) > 0) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-edit-loading');
await page.waitForTimeout(1900);
await page.unroute(`**/api/v1/invoices/${target._id}`).catch(() => {});

// Success: adjust a sent invoice through the real form, save, and verify the
// detail route after the server write. The write is deterministic/idempotent.
let text = (await page.locator('body').textContent()) ?? '';
if (
  /Edit Invoice/i.test(text) &&
  /Current total/i.test(text) &&
  !/Auto-calculated total/i.test(text)
)
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-edit-success-form');
await page.getByLabel(/Other charges/i).fill('600');
await captureBoth(page, 'money-admin-invoice-edit-partial-dirty');
await page.getByRole('button', { name: /Save Changes/i }).click();
await page.waitForURL(`**/invoices/${target._id}`, { timeout: 10000 });
await page.waitForTimeout(1600);
const reread = await apiData(`invoices/${target._id}`);
if (Number(reread.otherCharges) === 600) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-edit-success-detail');

// Error: a missing invoice id is an error surface, not an enabled edit form.
await page.goto(`${WEB}/invoices/000000000000000000000000/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2200);
text = (await page.locator('body').textContent()) ?? '';
const enabledInputs = await page.locator('input:not([disabled])').count();
if (/invoice not found|error|could not be loaded/i.test(text) && enabledInputs < 4)
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-edit-error-missing');

// Partial: payment-driven status cannot be set by hand; a dirty edit is only a draft input.
const partialPage = page;
await partialPage.goto(`${WEB}/invoices/${partialRows[0]._id}/edit`, {
  waitUntil: 'domcontentloaded',
});
await partialPage.waitForTimeout(1500);
text = (await partialPage.locator('body').textContent()) ?? '';
const statusControl = await partialPage.getByLabel(/Invoice status/i).count();
if (/partially paid/i.test(text) && /payment-driven/i.test(text) && statusControl === 0)
  result.passed += 1;
else result.failed += 1;
await captureBoth(partialPage, 'money-admin-invoice-edit-partial-payment-driven');

// Impossible: a paid invoice is locked and has no save control.
await page.goto(`${WEB}/invoices/${paidRows[0]._id}/edit`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
text = (await page.locator('body').textContent()) ?? '';
const saveCount = await page.getByRole('button', { name: /Save Changes/i }).count();
const rentDisabled = await page
  .getByLabel(/Rent amount/i)
  .isDisabled()
  .catch(() => false);
if (/paid and locked/i.test(text) && saveCount === 0 && rentDisabled) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-edit-impossible-paid');

console.log(JSON.stringify({ ok: result.failed === 0, invoiceEditWalk: result }, null, 2));
await browser.close();
if (result.failed > 0) process.exit(1);
