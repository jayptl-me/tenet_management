#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  PORTAL,
  capturePortal,
  semantics,
  finishPortal,
} from './portal-edge-lib.mjs';
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
async function loginToken() {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  }).then((r) => r.json());
  return login.data?.accessToken;
}
const token = await loginToken();
async function selectAccountTheme(id) {
  const response = await fetch(`${API}/auth/theme`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ themePreference: id }),
  });
  if (response.status !== 200) throw new Error(`theme select failed ${response.status}`);
}
async function openSized(width, mode, theme) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    colorScheme: mode,
    storageState: state,
  });
  await context.addInitScript((themeId) => {
    window.localStorage.setItem('flutter.tenet_theme', JSON.stringify(themeId));
  }, theme);
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#/tenant/room`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5200);
  for (let i = 0; i < 18; i++) {
    await page
      .evaluate(() =>
        document
          .querySelector('flt-semantics-placeholder')
          ?.dispatchEvent(new MouseEvent('click', { bubbles: true })),
      )
      .catch(() => {});
    await page.waitForTimeout(650);
    if ((await page.locator('flt-semantics[role="button"]').count()) > 1) break;
  }
  await page.waitForTimeout(2200);
  return { context, page };
}
async function bedPositions(page) {
  return page.locator('flt-semantics').evaluateAll((nodes) => {
    for (const n of nodes) {
      const label = (n.getAttribute('aria-label') || n.textContent || '').trim();
      if (label.startsWith('Bed A') && label.includes('Bed B')) {
        const r = n.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
      }
    }
    return null;
  });
}
async function captureConfig(width, theme, slug) {
  await selectAccountTheme(theme);
  const texts = [];
  const positions = [];
  for (const mode of ['light', 'dark']) {
    const { context, page } = await openSized(width, mode, theme);
    await capturePortal(page, `portal-tenant-room-bedrow-${slug}-${width}`, mode);
    texts.push(await semantics(page));
    positions.push(await bedPositions(page));
    await context.close();
  }
  return { text: texts.join('\n'), positions };
}
const soft390 = await captureConfig(390, 'softClay', 'softclay');
const soft600 = await captureConfig(600, 'softClay', 'softclay');
const soft900 = await captureConfig(900, 'softClay', 'softclay');
const teal390 = await captureConfig(390, 'calmTeal', 'calmteal');
const teal600 = await captureConfig(600, 'calmTeal', 'calmteal');
const teal900 = await captureConfig(900, 'calmTeal', 'calmteal');
await selectAccountTheme('softClay');
const hashes = {};
for (const theme of ['softclay', 'calmteal']) {
  for (const width of [390, 600, 900]) {
    for (const mode of ['light', 'dark']) {
      const file = `docs/audit/captures/2026-12-01/portal-tenant-room-bedrow-${theme}-${width}-${mode}.png`;
      hashes[`${theme}-${width}-${mode}`] = createHash('sha256')
        .update(readFileSync(file))
        .digest('hex');
    }
  }
}
check(
  result,
  'room-bedrow-theme-capture-pixels-differ',
  [390, 600, 900].every((width) =>
    ['light', 'dark'].every(
      (mode) => hashes[`softclay-${width}-${mode}`] !== hashes[`calmteal-${width}-${mode}`],
    ),
  ),
  JSON.stringify(hashes),
);
console.log('BEDROW_CAPTURE_SHA256 ' + JSON.stringify(hashes, null, 2));
const allText = [soft390, soft600, soft900, teal390, teal600, teal900]
  .map((x) => x.text)
  .join('\n');
check(
  result,
  'room-bedrow-content-still-visible-all-widths-themes',
  allText.includes('Since 01 Jun 2025') &&
    allText.includes('₹8,000 / month') &&
    allText.includes('Audit Spine Tenant') &&
    !allText.includes('OVERFLOWED'),
  allText.slice(0, 1800),
);
const narrowGeometry = soft390.positions.every(
  (p) => p && Math.abs(p.x - 16) < 4 && p.width > 350 && p.width < 370 && p.height > 220,
);
const midGeometry = soft600.positions.every(
  (p) => p && Math.abs(p.x - 16) < 4 && p.width > 560 && p.width < 580 && p.height < 190,
);
const wideGeometry = soft900.positions.every(
  (p) => p && Math.abs(p.x - 16) < 4 && p.width > 860 && p.width < 880 && p.height < 190,
);
check(
  result,
  'room-bedrow-390-stacks-full-width-and-900-shares-row',
  narrowGeometry && midGeometry && wideGeometry,
  JSON.stringify({ narrow: soft390.positions, wide: soft900.positions }).slice(0, 1800),
);
await finishPortal(browser, result, 'portalTenantRoomBedrowResponsiveWalk');
