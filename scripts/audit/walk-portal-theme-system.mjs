#!/usr/bin/env node
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  openPortal,
  finishPortal,
} from './portal-edge-lib.mjs';
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const themes = ['softClay', 'calmTeal', 'warmEditorial', 'softNeumorph', 'sageSand', 'boldAmber'];
for (const id of themes) {
  const setup = async (c) => {
    await c.addInitScript((v) => localStorage.setItem('flutter.tenet_theme', v), id);
  };
  for (const [route, label] of [
    ['/tenant', 'home'],
    ['/tenant/meals', 'meals'],
  ]) {
    for (const mode of ['light', 'dark']) {
      const { context, page } = await openPortal(browser, state, mode, route, setup);
      const text = await page
        .locator('flt-semantics')
        .evaluateAll((xs) => xs.map((x) => x.textContent || '').join('\n'));
      const file = `docs/audit/captures/2026-12-01/theme-${id}-${label}-${mode}.png`;
      await page.screenshot({ path: file, fullPage: true });
      check(result, `${id}-${label}-${mode}`, text.length > 80, file);
      await context.close();
    }
  }
}
const setup = async (c) => {
  await c.addInitScript(() => localStorage.setItem('flutter.tenet_theme', 'softClay'));
};
const { context, page } = await openPortal(browser, state, 'light', '/tenant/settings', setup);
const text = await page
  .locator('flt-semantics')
  .evaluateAll((xs) => xs.map((x) => x.textContent || '').join('\n'));
check(
  result,
  'settings-picker-shows-six-themes',
  ['Soft Clay', 'Calm Teal', 'Warm Editorial', 'Soft Neumorph', 'Sage & Sand', 'Bold Amber'].every(
    (x) => text.includes(x),
  ),
  text.slice(0, 1600),
);
await page.screenshot({
  path: 'docs/audit/captures/2026-12-01/theme-picker-light.png',
  fullPage: true,
});
await context.close();
await finishPortal(browser, result, 'portalThemeSystemWalk');
