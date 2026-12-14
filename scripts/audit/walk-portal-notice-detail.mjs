#!/usr/bin/env node
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolveAuditConfig } from './config.mjs';
const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const { portalBaseUrl: base, captureDir: OUT } = resolveAuditConfig();
mkdirSync(OUT, { recursive: true });
let passed = 0,
  failed = 0,
  notes = [];
const check = (n, ok, d = '') => {
  if (ok) passed++;
  else {
    failed++;
    notes.push(`${n}: ${d}`);
  }
};
const browser = await chromium.launch({ headless: true });
async function login(light, x) {
  const p = await light.newPage();
  await p.goto(`${base}/#/login`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(5200);
  await p.mouse.click(x, 590);
  await p.waitForTimeout(400);
  await p.mouse.click(445, 542);
  await p.waitForTimeout(6500);
  return p;
}
async function walk(role, x, route) {
  const light = await browser.newContext({
    viewport: { width: 900, height: 900 },
    colorScheme: 'light',
  });
  const p = await login(light, x);
  await p.goto(`${base}/#${route}`);
  await p.waitForTimeout(3500);
  await p.mouse.click(450, 105);
  await p.waitForTimeout(1000);
  await p.screenshot({
    path: `${OUT}/portal-${role}-notice-detail-success-light.png`,
    fullPage: true,
  });
  check(`${role}-notice-detail-light-capture`, true);
  const state = await light.storageState();
  await light.close();
  const dark = await browser.newContext({
    viewport: { width: 900, height: 900 },
    colorScheme: 'dark',
    storageState: state,
  });
  const d = await dark.newPage();
  await d.goto(`${base}/#${route}`);
  await d.waitForTimeout(3500);
  await d.mouse.click(450, 105);
  await d.waitForTimeout(1000);
  await d.screenshot({
    path: `${OUT}/portal-${role}-notice-detail-success-dark.png`,
    fullPage: true,
  });
  check(`${role}-notice-detail-dark-url`, d.url().includes(route), d.url());
  await dark.close();
}
await walk('tenant', 360, '/tenant/notices');
await walk('guardian', 535, '/guardian/notices');
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, portalNoticeDetailWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
