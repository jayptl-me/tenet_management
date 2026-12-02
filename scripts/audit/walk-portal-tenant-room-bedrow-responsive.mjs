#!/usr/bin/env node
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
