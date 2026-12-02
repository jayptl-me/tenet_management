import { createRequire } from 'node:module';
import { mkdirSync, statSync } from 'node:fs';
export const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);
export const PORTAL = process.env.PORTAL_BASE_URL ?? 'http://localhost:8080';
export const OUT = process.env.CAPTURE_DIR ?? 'docs/audit/captures/2026-12-01';
mkdirSync(OUT, { recursive: true });
export function portalResult() {
  return { attempted: true, passed: 0, failed: 0, notes: [] };
}
export function check(result, name, ok, notes = '') {
  if (ok) result.passed++;
  else {
    result.failed++;
    result.notes.push(`${name}: ${notes}`);
  }
}
export async function portalLoginState(browser) {
  const context = await browser.newContext({
    viewport: { width: 900, height: 900 },
    colorScheme: 'light',
  });
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(7500);
  await page.mouse.click(360, 590);
  await page.waitForTimeout(500);
  await page.mouse.click(445, 542);
  await page.waitForURL('**/#/tenant', { timeout: 25000 });
  await page.waitForTimeout(1500);
  const state = await context.storageState();
  await context.close();
  return state;
}
export async function openPortal(browser, state, mode, path, setup) {
  const context = await browser.newContext({
    viewport: { width: 900, height: 900 },
    colorScheme: mode,
    storageState: state,
    permissions: ['geolocation'],
    geolocation: { latitude: 28.6139, longitude: 77.209 },
  });
  if (setup) await setup(context);
  const page = await context.newPage();
  await page.goto(`${PORTAL}/#${path}`, { waitUntil: 'domcontentloaded' });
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
export async function semantics(page) {
  return (
    await page
      .locator('flt-semantics')
      .evaluateAll((xs) => {
        const out = [];
        for (const x of xs) {
          const label = (x.getAttribute('aria-label') || '').trim();
          if (label) out.push(label);
          if (!x.querySelector('flt-semantics')) {
            const text = (x.textContent || '').trim();
            if (text && text !== label) out.push(text);
          }
        }
        return [...new Set(out)];
      })
      .catch(() => [])
  ).join('\n');
}
export async function capturePortal(page, name, mode) {
  const file = `${OUT}/${name}-${mode}.png`;
  await page.screenshot({ path: file, fullPage: true });
  return statSync(file).size;
}
export async function captureBothModes(browser, state, path, name, setup, beforeCapture) {
  const out = {};
  for (const mode of ['light', 'dark']) {
    const { context, page } = await openPortal(browser, state, mode, path, setup);
    if (beforeCapture) await beforeCapture(page, mode);
    out[mode] = await capturePortal(page, name, mode);
    out[`${mode}Text`] = await semantics(page);
    await context.close();
  }
  return out;
}
export async function finishPortal(browser, result, key) {
  console.log(JSON.stringify({ ok: result.failed === 0, [key]: result }, null, 2));
  await browser.close();
  if (result.failed) process.exit(1);
}
