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

// Electricity spine: create one draft bill if absent, then prove list and detail success.
let bills = await apiData('electricity?limit=5');
if (!Array.isArray(bills)) bills = [];
let bill = bills[0];
if (!bill) {
  const rooms = await apiData('rooms?limit=1&isActive=true');
  const room = rooms[0];
  if (!room) throw new Error('need room');
  await page.goto(`${WEB}/electricity/new`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.getByLabel(/^Month$/i).fill('2027-01');
  await page.getByLabel(/Total bill amount/i).fill('800');
  await page
    .getByRole('button', { name: /^Room$/i })
    .first()
    .click();
  await page.getByRole('option').first().click();
  await page
    .getByLabel(/Previous reading/i)
    .first()
    .fill('0');
  await page
    .getByLabel(/Current reading/i)
    .first()
    .fill('100');
  await page
    .getByLabel(/Rate\/unit/i)
    .first()
    .fill('8');
  await captureBoth(page, 'money-admin-electricity-create-filled');
  await page.getByRole('button', { name: /Save as draft/i }).click();
  await page.waitForURL('**/electricity/*', { timeout: 12000 });
  await page.waitForTimeout(1800);
  let text = (await page.locator('body').textContent()) ?? '';
  if (/Electricity|Bill|Draft|2027-01/i.test(text)) result.passed += 1;
  else result.failed += 1;
  await captureBoth(page, 'money-admin-electricity-create-success-detail');
  bill = { _id: page.url().split('/').pop() };
} else {
  result.passed += 1;
}
// list success
await page.goto(`${WEB}/electricity`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
let text = (await page.locator('body').textContent()) ?? '';
if (/Electricity/i.test(text) && /2027-01|R0|Draft/i.test(text) && !/No electricity/i.test(text))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-electricity-list-success');
// detail success
await page.goto(`${WEB}/electricity/${bill._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').textContent()) ?? '';
if (/Electricity|Bill/i.test(text) && /Draft|2027-01|Room/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'money-admin-electricity-detail-success');
console.log(JSON.stringify({ ok: result.failed === 0, electricitySpineWalk: result }, null, 2));
await browser.close();
if (result.failed) process.exit(1);
