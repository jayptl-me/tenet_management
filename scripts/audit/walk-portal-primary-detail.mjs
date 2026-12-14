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
async function login(ctx, x) {
  const p = await ctx.newPage();
  await p.goto(`${base}/#/login`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(5200);
  await p.mouse.click(x, 590);
  await p.waitForTimeout(400);
  await p.mouse.click(445, 542);
  await p.waitForTimeout(6500);
  return p;
}
async function captureSet(role, x, items) {
  const light = await browser.newContext({
    viewport: { width: 900, height: 900 },
    colorScheme: 'light',
  });
  const p = await login(light, x);
  for (const [slug, route] of items) {
    await p.goto(`${base}/#${route}`);
    await p.waitForTimeout(3200);
    check(`${role}-${slug}-detail-url`, p.url().includes(route), p.url());
    await p.screenshot({
      path: `${OUT}/portal-${role}-${slug}-detail-success-light.png`,
      fullPage: true,
    });
  }
  const state = await light.storageState();
  await light.close();
  const dark = await browser.newContext({
    viewport: { width: 900, height: 900 },
    colorScheme: 'dark',
    storageState: state,
  });
  const d = await dark.newPage();
  for (const [slug, route] of items) {
    await d.goto(`${base}/#${route}`);
    await d.waitForTimeout(3200);
    check(`${role}-${slug}-detail-dark-url`, d.url().includes(route), d.url());
    await d.screenshot({
      path: `${OUT}/portal-${role}-${slug}-detail-success-dark.png`,
      fullPage: true,
    });
  }
  await dark.close();
}
await captureSet('tenant', 360, [
  ['room', '/tenant/room'],
  ['profile', '/tenant/profile'],
]);
await captureSet('guardian', 535, [
  ['ward-home', '/guardian'],
  ['profile-privacy', '/guardian/profile'],
]);
await browser.close();
console.log(
  JSON.stringify(
    { ok: failed === 0, portalPrimaryDetailWalk: { attempted: true, passed, failed, notes } },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
