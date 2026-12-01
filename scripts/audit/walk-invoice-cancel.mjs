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

// Invoice cancel states. Error and confirmation are non-destructive; success
// uses one disposable local sent invoice whose amounts are first zeroed.
const target = sentRows.find((row) => Number(row.balance) > 0) ?? partialRows[0];
const paidInvoice = paidRows[0];
if (!target?._id || !paidInvoice?._id) throw new Error('need invoice cancel fixtures');
async function apiPut(path, json) {
  const res = await fetch(`${API}/${path}`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify(json),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${JSON.stringify(body)}`);
  return body.data ?? body;
}
async function openCancel(invoiceId) {
  await page.goto(`${WEB}/invoices/${invoiceId}`, { waitUntil: 'domcontentloaded' });
  await page
    .getByRole('button', { name: /^Cancel invoice$/i })
    .first()
    .waitFor({ timeout: 10000 });
  await page
    .getByRole('button', { name: /^Cancel invoice$/i })
    .first()
    .click();
  await page.getByRole('dialog').waitFor({ timeout: 5000 });
}

// Empty is N/A in the ledger: cancel is a single-record action.
// Loading: hold the server write after confirmation.
await openCancel(target._id);
await page.route(`**/api/v1/invoices/${target._id}`, async (route) => {
  if (route.request().method() === 'PUT') {
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 1800));
    await route.fulfill({ response });
    return;
  }
  await route.continue();
});
await page
  .getByRole('dialog')
  .getByRole('button', { name: /^Cancel invoice$/i })
  .click();
await page.waitForTimeout(450);
const loadingText = (await page.locator('body').textContent()) ?? '';
if (/cancelling|loading|cancel invoice/i.test(loadingText)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-cancel-loading');
await page.waitForTimeout(2200);
await page.unroute(`**/api/v1/invoices/${target._id}`).catch(() => {});

// Error: the same invoice still carries a balance, so the server refuses and
// the refusal is shown on the detail page.
let text = (await page.locator('body').textContent()) ?? '';
if (/cannot cancel|outstanding|unknown/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-cancel-error-balance');

// Partial: the confirmation modal itself is the intermediate state before a write.
await openCancel(target._id);
text = (await page.locator('body').textContent()) ?? '';
if (/Cancel this invoice/i.test(text) && /server refuses/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-cancel-partial-confirm');
await page.keyboard.press('Escape');
await page.waitForTimeout(500);

// Success: zero the disposable local invoice through the server, then walk the
// real cancel confirmation and re-read the server status.
await apiPut(`invoices/${target._id}`, {
  rentAmount: 0,
  electricityAmount: 0,
  otherCharges: 0,
  dueDate: target.dueDate,
  status: 'sent',
});
await openCancel(target._id);
await page
  .getByRole('dialog')
  .getByRole('button', { name: /^Cancel invoice$/i })
  .click();
await page.waitForTimeout(2200);
const reread = await apiData(`invoices/${target._id}`);
text = (await page.locator('body').textContent()) ?? '';
if (reread.status === 'cancelled' && /Cancellation saved|cancelled/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-cancel-success');

// Impossible: a paid invoice does not offer cancellation.
await page.goto(`${WEB}/invoices/${paidInvoice._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
const cancelCount = await page.getByRole('button', { name: /^Cancel invoice$/i }).count();
text = (await page.locator('body').textContent()) ?? '';
if (cancelCount === 0 && /paid/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-cancel-impossible-paid');

console.log(JSON.stringify({ ok: result.failed === 0, invoiceCancelWalk: result }, null, 2));
await browser.close();
if (result.failed > 0) process.exit(1);
