#!/usr/bin/env node
import { createRequire } from 'node:module';
import { mkdirSync, statSync } from 'node:fs';
const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
const OUT = 'docs/audit/captures/2026-12-01';
mkdirSync(OUT, { recursive: true });
const base = process.env.PORTAL_BASE_URL ?? 'http://localhost:8080';
const api = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
async function apiData(path) {
  const login = await fetch(`${api}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  const token = login.data?.accessToken ?? login.data?.token;
  const res = await fetch(`${api}/${path}`, { headers: { authorization: `Bearer ${token}` } }).then(
    (r) => r.json(),
  );
  return res.data ?? res;
}
const visitors = await apiData('visitors/my');
const visitorId =
  (Array.isArray(visitors) ? visitors[0] : null)?._id ??
  (Array.isArray(visitors) ? visitors[0] : null)?.id;
const guardianRoutes = [
  ['ward-home', '/guardian', '#/guardian'],
  ['ward-attendance', '/guardian/attendance', '#/guardian/attendance'],
  ['ward-leaves', '/guardian/leaves', '#/guardian/leaves'],
  ['notices', '/guardian/notices', '#/guardian/notices'],
  ['profile-privacy', '/guardian/profile', '#/guardian/profile'],
];
const visitorRoutes = [
  ['visitor-home', '/visitor', '#/visitor'],
  ['visitor-register', '/visitor/register', '#/visitor/register'],
  ['visitor-status', `/visitor/status?id=${visitorId ?? ''}`, '#/visitor/status'],
];
let passed = 0;
const failures = [];
function pass(n, ok, d = '') {
  if (ok) passed++;
  else failures.push(`${n}: ${d}`);
}
async function login(page, x) {
  await page.goto(`${base}/#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5200);
  await page.mouse.click(x, 590);
  await page.waitForTimeout(400);
  await page.mouse.click(445, 542);
  await page.waitForTimeout(6500);
}
async function captureSet(browser, role, routes, state) {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({
      viewport: { width: 900, height: 900 },
      colorScheme: scheme,
      storageState: state,
    });
    const page = await ctx.newPage();
    for (const [slug, path, hash] of routes) {
      await page.goto(`${base}/#${path}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(3000);
      pass(`${role}-${slug}-${scheme}-url`, page.url().includes(hash), page.url());
      const file = `${OUT}/portal-${role}-${slug}-list-success-${scheme}.png`;
      await page.screenshot({ path: file, fullPage: true });
      pass(
        `${role}-${slug}-${scheme}-capture`,
        statSync(file).size > 10000,
        `${statSync(file).size}`,
      );
    }
    await ctx.close();
  }
}
const browser = await chromium.launch({ headless: true });
const tenantCtx = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'light',
});
const tenantPage = await tenantCtx.newPage();
await login(tenantPage, 360);
const tenantState = await tenantCtx.storageState();
await tenantCtx.close();
await captureSet(browser, 'visitor-desk', visitorRoutes, tenantState);
const guardianCtx = await browser.newContext({
  viewport: { width: 900, height: 900 },
  colorScheme: 'light',
});
const guardianPage = await guardianCtx.newPage();
await login(guardianPage, 535);
const guardianState = await guardianCtx.storageState();
await guardianCtx.close();
await captureSet(browser, 'guardian', guardianRoutes, guardianState);
await browser.close();
const failed = failures.length;
console.log(
  JSON.stringify(
    {
      ok: failed === 0,
      guardianVisitorSpineWalk: { attempted: true, passed, failed, notes: failures },
    },
    null,
    2,
  ),
);
process.exit(failed ? 1 : 0);
