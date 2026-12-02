#!/usr/bin/env node
import { adminPage, captureBoth, finishSpine, spineResult, loginToken, API } from './spine-lib.mjs';
const R = '6b0f0fc26451557b52b3e485';
const result = spineResult();
const check = (n, ok, notes = '') => {
  ok ? result.passed++ : (result.failed++, result.notes.push(`${n}: ${notes}`));
};
const { browser, page } = await adminPage();
await page.goto(`http://localhost:3000/washing-machines/${R}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(4300);
const text = await page.locator('body').innerText();
check(
  'washing-delete-ui-absent',
  !/\bDelete\b/i.test(text) && !text.includes('Retire'),
  text.match(/.{0,80}(Delete|Retire).{0,100}/i)?.[0] ?? 'no delete copy',
);
await captureBoth(page, 'home-admin-washing-machines-retire-impossible');
const token = await loginToken();
const res = await fetch(`${API}/washing-machines/${R}`, {
  method: 'DELETE',
  headers: { authorization: 'Bearer ' + token },
});
const body = await res.text();
check(
  'washing-delete-server-refused',
  res.status === 404 || res.status === 405,
  `HTTP ${res.status} ${body.slice(0, 250)}`,
);
await finishSpine(browser, result, 'washingMachinesDeleteEdgeWalk');
