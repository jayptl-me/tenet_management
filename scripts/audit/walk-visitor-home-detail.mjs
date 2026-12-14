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
const light = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'light',
});
const p = await light.newPage();
await p.goto(`${base}/#/login`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(5200);
await p.mouse.click(360, 590);
await p.waitForTimeout(400);
await p.mouse.click(445, 542);
await p.waitForTimeout(6500);
await p.goto(`${base}/#/visitor`);
await p.waitForTimeout(3500);
await p.mouse.click(500, 160);
await p.waitForTimeout(2500);
check('visitor-home-detail-url', p.url().includes('#/visitor/status?id='), p.url());
await p.screenshot({ path: `${OUT}/portal-visitor-home-detail-success-light.png`, fullPage: true });
const state = await light.storageState();
await light.close();
const dark = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'dark',
  storageState: state,
});
const d = await dark.newPage();
await d.goto(`${base}/#/visitor`);
await d.waitForTimeout(3500);
await d.mouse.click(500, 160);
await d.waitForTimeout(2500);
check('visitor-home-detail-dark-url', d.url().includes('#/visitor/status?id='), d.url());
await d.screenshot({ path: `${OUT}/portal-visitor-home-detail-success-dark.png`, fullPage: true });
await dark.close();
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, visitorHomeDetailWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
