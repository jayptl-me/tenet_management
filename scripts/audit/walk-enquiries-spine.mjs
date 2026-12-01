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

// Enquiries spine: create one lead if absent, then prove list/detail success.
let enquiries = await apiData('enquiries?limit=100');
if (!Array.isArray(enquiries)) enquiries = [];
let enquiry = enquiries.find((q) => q.phone === '+919000000004') ?? enquiries[0];
if (!enquiries.some((q) => q.phone === '+919000000004')) {
  await page.goto(`${WEB}/enquiries/new`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.getByLabel(/^Name$/i).fill('Audit Spine Enquiry');
  await page.getByLabel(/^Phone$/i).fill('+919000000004');
  await page.getByLabel(/^Email$/i).fill('audit.spine.enquiry@example.com');
  await page.getByLabel(/Initial Message/i).fill('Audit spine enquiry message');
  await captureBoth(page, 'people-admin-enquiry-create-filled');
  await page.getByRole('button', { name: /Save Enquiry/i }).click();
  await page.waitForURL('**/enquiries', { timeout: 10000 });
  await page.waitForTimeout(1600);
  let text = (await page.locator('body').innerText()) ?? '';
  if (/Enquiries/i.test(text) && /Audit Spine Enquiry/i.test(text)) result.passed += 1;
  else result.failed += 1;
  await captureBoth(page, 'people-admin-enquiry-create-success-list');
  enquiries = await apiData('enquiries?limit=100');
  enquiry = enquiries.find((q) => q.phone === '+919000000004');
} else result.passed += 1;
if (!enquiry?._id) throw new Error('enquiry missing');
await page.goto(`${WEB}/enquiries`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
let text = (await page.locator('body').innerText()) ?? '';
if (/Enquiries/i.test(text) && /Audit Spine Enquiry/i.test(text) && !/No enquiries/i.test(text))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'people-admin-enquiries-list-success');
await page.goto(`${WEB}/enquiries/${enquiry._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
text = (await page.locator('body').innerText()) ?? '';
if (/Audit Spine Enquiry/i.test(text) && /Phone|Sharing|Source|Message/i.test(text))
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'people-admin-enquiry-detail-success');
console.log(JSON.stringify({ ok: result.failed === 0, enquirySpineWalk: result }, null, 2));
await browser.close();
if (result.failed) process.exit(1);
