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

// Loading: hold the real invoice detail read and capture the designed skeleton.
await page.route(`**/api/v1/invoices/${successInvoice._id}`, async (route) => {
  const response = await route.fetch();
  await new Promise((resolve) => setTimeout(resolve, 1800));
  await route.fulfill({ response });
});
await page.goto(`${WEB}/invoices/${successInvoice._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(450);
const loadingSkeletons = await page.locator('.animate-pulse').count();
if (loadingSkeletons > 0) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-detail-loading');
await page.waitForTimeout(1900);
await page.unroute(`**/api/v1/invoices/${successInvoice._id}`).catch(() => {});

// Success: server money, tenant context, lifecycle and actions render together.
let text = (await page.locator('body').textContent()) ?? '';
if (
  /Invoice Total/i.test(text) &&
  /Payment received/i.test(text) &&
  /Tenant Information|Billed to/i.test(text) &&
  /INV-/i.test(text)
)
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-detail-success');

// Partial: use an existing partial invoice when one exists; otherwise record
// half of a sent invoice through the real modal once, then re-read the server.
let partialInvoice = partialRows[0];
const receiptProofExists = existsSync(
  `${OUT}/money-admin-invoice-detail-partial-receipt-light.png`,
);
if (!partialInvoice || (!receiptProofExists && partialInvoice.balance >= 2)) {
  const seed =
    partialInvoice ??
    sentRows.find((row) => typeof row.balance === 'number' && row.balance >= 2000);
  if (!seed) throw new Error('need a sent invoice with enough balance to create partial proof');
  await page.goto(`${WEB}/invoices/${seed._id}`, { waitUntil: 'domcontentloaded' });
  await page
    .getByRole('button', { name: /Record Payment/i })
    .first()
    .waitFor({ timeout: 10000 });
  await page
    .getByRole('button', { name: /Record Payment/i })
    .first()
    .click();
  await page
    .getByRole('dialog')
    .getByText(/Balance Due/i)
    .waitFor({ timeout: 5000 });
  const amount = partialInvoice ? 1 : Math.floor((seed.balance / 2) * 100) / 100;
  await page.locator('#modal-payment-amount').fill(String(amount));
  await captureBoth(page, 'money-admin-invoice-detail-partial-record-form');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Record /i })
    .click();
  await page.getByRole('heading', { name: /Payment receipt/i }).waitFor({ timeout: 10000 });
  await captureBoth(page, 'money-admin-invoice-detail-partial-receipt');
  await page.getByRole('dialog').getByText('Close', { exact: true }).click();
  await page.waitForTimeout(2200);
  const reread = await apiData(`invoices/${seed._id}`);
  if (reread.status !== 'partial')
    throw new Error(`expected partial invoice, got ${reread.status}`);
  partialInvoice = reread;
}
await page.goto(`${WEB}/invoices/${partialInvoice._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
text = (await page.locator('body').textContent()) ?? '';
if (/partial/i.test(text) && /% paid/i.test(text) && /remaining/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-detail-partial');

// Error: a missing invoice id is an error surface, not a blank detail page.
await page.goto(`${WEB}/invoices/000000000000000000000000`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2000);
text = (await page.locator('body').textContent()) ?? '';
if (/invoice not found|could not be loaded|error/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-detail-error-missing');

// Impossible: settled money is not offered for collection or cancellation.
const paidInvoice = paidRows[0];
await page.goto(`${WEB}/invoices/${paidInvoice._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
const collectCount = await page.getByRole('button', { name: /^Record Payment$/i }).count();
const cancelCount = await page.getByRole('button', { name: /^Cancel invoice$/i }).count();
text = (await page.locator('body').textContent()) ?? '';
if (collectCount === 0 && cancelCount === 0 && /paid/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-invoice-detail-impossible-paid');

console.log(JSON.stringify({ ok: result.failed === 0, invoiceDetailWalk: result }, null, 2));
await browser.close();
if (result.failed > 0) process.exit(1);
