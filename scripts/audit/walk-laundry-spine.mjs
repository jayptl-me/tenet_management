#!/usr/bin/env node
/* Walk the laundry admin spine on the running local app, light and dark. */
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

const token = await loginToken();
async function apiData(path) {
  const res = await fetch(`${API}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return body.data ?? body;
}

const result = { attempted: true, passed: 0, failed: 0, notes: [] };
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(12000);
await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
await page.fill('input#email', adminEmail);
await page.fill('input#password', adminPassword);
await page.click('button[type="submit"]');
await page.waitForURL(/dashboard/, { timeout: 15000 });

const minute = Math.floor(Date.now() / 1000) % 1440;
const slotTime = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const note = `Two shirts and a bedsheet ${slotTime}`;

await page.goto(`${WEB}/laundry/new`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await page.getByRole('button', { name: /^Resident$/i }).click();
await page.getByRole('option').first().click();
await page.getByRole('button', { name: /^Slot date$/i }).click();
await page.getByRole('button', { name: /^Today$/i }).click();
await page.getByLabel(/^Slot time$/i).fill(slotTime);
await page.getByLabel(/^Number of items$/i).fill('7');
await page.getByLabel(/^Notes \(optional\)$/i).fill(note);
await captureBoth(page, 'home-admin-laundry-create-filled');
await page.getByRole('button', { name: /Book the slot/i }).click();
await page.waitForURL(/\/laundry\/[a-f\d]{24}$/i, { timeout: 15000 });
await page.waitForTimeout(1800);
let text = (await page.locator('body').innerText()) ?? '';
if (new RegExp(note, 'i').test(text) && /booked|items/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'home-admin-laundry-create-success-detail');

let rows = await apiData('laundry-slots?limit=100');
if (!Array.isArray(rows)) rows = [];
const slot = rows.find((row) => String(row.notes ?? '').includes(note));
if (!slot?._id) throw new Error('laundry slot missing after create');

await page.goto(`${WEB}/laundry`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
if (
  /Laundry/i.test(text) &&
  /Aarav Kapoor|Rahul Sharma|Priya Mehta/i.test(text) &&
  text.includes(slotTime) &&
  !/No laundry/i.test(text)
)
  result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'home-admin-laundry-list-success');

await page.goto(`${WEB}/laundry/${slot._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
if (new RegExp(note, 'i').test(text) && /booked|items|Resident/i.test(text)) result.passed += 1;
else result.failed += 1;
await captureBoth(page, 'home-admin-laundry-detail-success');

console.log(JSON.stringify({ ok: result.failed === 0, laundrySpineWalk: result }, null, 2));
await browser.close();
if (result.failed) process.exit(1);
