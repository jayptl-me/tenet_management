#!/usr/bin/env node
import { createRequire } from 'node:module';
import { mkdirSync, statSync } from 'node:fs';
import { resolveAuditConfig } from './config.mjs';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const { portalBaseUrl: base, captureDir: OUT } = resolveAuditConfig();
mkdirSync(OUT, { recursive: true });
const routes = [
  ['home', '/tenant', '#/tenant'],
  ['invoices', '/tenant/invoices', '#/tenant/invoices'],
  ['payments', '/tenant/payments', '#/tenant/payments'],
  ['visitors', '/tenant/visitors', '#/tenant/visitors'],
  ['leaves', '/tenant/leaves', '#/tenant/leaves'],
  ['attendance', '/tenant/attendance', '#/tenant/attendance'],
  ['complaints', '/tenant/complaints', '#/tenant/complaints'],
  ['services', '/tenant/services', '#/tenant/services'],
  ['electricity', '/tenant/electricity', '#/tenant/electricity'],
  ['meals', '/tenant/meals', '#/tenant/meals'],
  ['notices', '/tenant/notices', '#/tenant/notices'],
  ['laundry', '/tenant/laundry', '#/tenant/laundry'],
  ['washing-machines', '/tenant/washing-machines', '#/tenant/washing-machines'],
  ['room', '/tenant/room', '#/tenant/room'],
  ['notifications', '/tenant/notifications', '#/tenant/notifications'],
  ['profile', '/tenant/profile', '#/tenant/profile'],
];
const failures = [];
let passed = 0;
function pass(name, ok, detail = '') {
  if (ok) passed += 1;
  else failures.push(`${name}${detail ? `: ${detail}` : ''}`);
}
async function login(page) {
  await page.goto(`${base}/#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5200);
  await page.mouse.click(360, 590);
  await page.waitForTimeout(500);
  await page.mouse.click(445, 542);
  await page.waitForURL('**/#/tenant', { timeout: 15000 });
  await page.waitForTimeout(2500);
}
const browser = await chromium.launch({ headless: true });
const light = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'light',
});
const lightPage = await light.newPage();
await login(lightPage);
const state = await light.storageState();
for (const [slug, path, hash] of routes) {
  await lightPage.goto(`${base}/#${path}`, { waitUntil: 'domcontentloaded' });
  await lightPage.waitForTimeout(3000);
  pass(`tenant-${slug}-light-url`, lightPage.url().includes(hash), lightPage.url());
  const file = `${OUT}/portal-tenant-${slug}-list-success-light.png`;
  await lightPage.screenshot({ path: file, fullPage: true });
  pass(`tenant-${slug}-light-capture`, statSync(file).size > 10000, `${statSync(file).size} bytes`);
}
await light.close();
const dark = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'dark',
  storageState: state,
});
const darkPage = await dark.newPage();
for (const [slug, path, hash] of routes) {
  await darkPage.goto(`${base}/#${path}`, { waitUntil: 'domcontentloaded' });
  await darkPage.waitForTimeout(3000);
  pass(`tenant-${slug}-dark-url`, darkPage.url().includes(hash), darkPage.url());
  const file = `${OUT}/portal-tenant-${slug}-list-success-dark.png`;
  await darkPage.screenshot({ path: file, fullPage: true });
  pass(`tenant-${slug}-dark-capture`, statSync(file).size > 10000, `${statSync(file).size} bytes`);
}
await dark.close();
await browser.close();
const failed = failures.length;
console.log(
  JSON.stringify(
    {
      ok: failed === 0,
      portalTenantSpineWalk: { attempted: true, passed, failed, notes: failures },
    },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
