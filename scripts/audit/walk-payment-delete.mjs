#!/usr/bin/env node
/* Walk payment ledger list states on the running local admin app, light and dark. */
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


const apiData = async (path) => {
  const token = await loginToken();
  const res = await fetch(`${API}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.json();
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return body.data ?? body;
};
const pendingRows = await apiData('payments?status=cancelled&limit=1');
const paidRows = await apiData('payments?status=paid&limit=1');
const target = pendingRows?.[0];
const paid = paidRows?.[0];
const targetInvoice = target?.invoiceNumber ?? target?.invoiceId?.invoiceNumber ?? 'INV-';
const paidInvoice = paid?.invoiceNumber ?? paid?.invoiceId?.invoiceNumber ?? 'INV-';
if (!target?._id || !paid?._id) throw new Error('need one cancelled and one paid payment');

async function openDeleteConfirm() {
  await page.goto(`${WEB}/payments?status=cancelled`, { waitUntil: 'domcontentloaded' });
  const firstDelete = page
    .getByRole('row')
    .getByRole('button', { name: 'Delete' })
    .first();
  await firstDelete.waitFor({ timeout: 10000 });
  await firstDelete.click();
  await page.getByText(/Delete payment\?/i).waitFor({ timeout: 5000 });
}

// Partial: the destructive write has not started; the app explains the consequence.
await openDeleteConfirm();
let text = (await page.locator('body').textContent()) ?? '';
if (/Delete payment\?/i.test(text) && /cannot be undone/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-delete-confirm');

// Loading: keep the write in flight without letting it reach the server.
await page.route('**/api/v1/payments/*', async (route) => {
  if (route.request().method() === 'DELETE') return; // never fulfills; browser close aborts it
  await route.continue();
});
await page.getByRole('dialog').getByRole('button', { name: /^Delete$/ }).click();
await page.waitForTimeout(500);
text = (await page.locator('body').textContent()) ?? '';
if (/Delete payment\?/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-delete-loading');
await page.unroute('**/api/v1/payments/*').catch(() => {});

// Error: the server refusal must be visible and must not become a success.
await openDeleteConfirm();
await page.route('**/api/v1/payments/*', async (route) => {
  if (route.request().method() !== 'DELETE') return route.continue();
  await route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ success: false, error: { message: 'Delete failed in audit proof' } }),
  });
});
await page.getByRole('dialog').getByRole('button', { name: /^Delete$/ }).click();
await page.waitForTimeout(1200);
text = (await page.locator('body').textContent()) ?? '';
if (/Delete failed in audit proof/i.test(text) && !/Deletion saved/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-delete-error');

// Impossible: a paid payment does not offer direct delete because verified money must be voided.
await page.goto(`${WEB}/payments?status=paid`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
const deleteCount = await page
  .getByRole('row')
  .getByRole('button', { name: 'Delete' })
  .count();
if (deleteCount === 0) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-payment-delete-impossible-paid');

console.log(JSON.stringify({ ok: result.failed === 0, paymentDeleteWalk: result }, null, 2));
await browser.close();
if (result.failed > 0) process.exit(1);
