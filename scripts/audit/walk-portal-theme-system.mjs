#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  chromium,
  portalResult,
  check,
  portalLoginState,
  openPortal,
  finishPortal,
} from './portal-edge-lib.mjs';

const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
const result = portalResult();
const browser = await chromium.launch({ headless: true });
const state = await portalLoginState(browser);
const themes = ['softClay', 'calmTeal', 'warmEditorial', 'softNeumorph', 'sageSand', 'boldAmber'];
const hashes = {};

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
  return response.status;
}

for (const id of themes) {
  const status = await selectAccountTheme(id);
  check(result, `${id}-account-theme-selected`, status === 200, `PATCH status ${status}`);
  const setup = async (c) => {
    await c.addInitScript(
      (v) => window.localStorage.setItem('flutter.tenet_theme', JSON.stringify(v)),
      id,
    );
  };
  for (const [route, label] of [
    ['/tenant', 'home'],
    ['/tenant/meals', 'meals'],
  ]) {
    for (const mode of ['light', 'dark']) {
      const { context, page } = await openPortal(browser, state, mode, route, setup);
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      );
      await page.waitForTimeout(500);
      const text = await page
        .locator('flt-semantics')
        .evaluateAll((xs) => xs.map((x) => x.textContent || '').join('\n'));
      const file = `docs/audit/captures/2026-12-01/theme-${id}-${label}-${mode}.png`;
      await page.screenshot({ path: file, fullPage: true });
      const sha = createHash('sha256').update(readFileSync(file)).digest('hex');
      hashes[`${id}-${label}-${mode}`] = sha;
      check(result, `${id}-${label}-${mode}`, text.length > 80, `${file} sha ${sha}`);
      await context.close();
    }
  }
}

for (const [label, mode] of [
  ['home', 'light'],
  ['home', 'dark'],
  ['meals', 'light'],
  ['meals', 'dark'],
]) {
  const seen = new Set(themes.map((id) => hashes[`${id}-${label}-${mode}`]));
  check(
    result,
    `theme-${label}-${mode}-pixel-hashes-differ`,
    seen.size === themes.length,
    JSON.stringify(themes.map((id) => [id, hashes[`${id}-${label}-${mode}`]])),
  );
}

await selectAccountTheme('softClay');
const setup = async (c) => {
  await c.addInitScript(() =>
    window.localStorage.setItem('flutter.tenet_theme', JSON.stringify('softClay')),
  );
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
console.log('THEME_CAPTURE_SHA256 ' + JSON.stringify(hashes, null, 2));
await finishPortal(browser, result, 'portalThemeSystemWalk');
