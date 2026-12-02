#!/usr/bin/env node
import {
  adminPage,
  apiData,
  captureBoth,
  expectText,
  finishSpine,
  loginToken,
  spineResult,
  WEB,
} from './spine-lib.mjs';

const token = await loginToken();
const { browser, page } = await adminPage();
const result = spineResult();
const stamp = Date.now().toString().slice(-8);
const title = `Water supply maintenance ${stamp}`;
const content = `Water supply will be off from 10 AM to 2 PM ${stamp}`;

await page.goto(`${WEB}/notices/new`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await page.getByLabel(/^Title$/i).fill(title);
await page.getByLabel(/^Content$/i).fill(content);
await captureBoth(page, 'comms-admin-notice-create-filled');
await page.getByRole('button', { name: /Post Notice/i }).click();
await page.waitForURL('**/notices', { timeout: 15000 });
await page.waitForTimeout(1800);
let text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/Notice/i, new RegExp(title, 'i')]);
await captureBoth(page, 'comms-admin-notice-create-success-list');

let rows = await apiData(token, 'notices?limit=100');
if (!Array.isArray(rows)) rows = [];
const notice = rows.find((row) => String(row.title ?? '') === title);
if (!notice?._id) throw new Error('notice missing after create');

await page.goto(`${WEB}/notices`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/Notice/i, new RegExp(title, 'i')]);
await captureBoth(page, 'comms-admin-notices-list-success');

await page.goto(`${WEB}/notices/${notice._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [new RegExp(title, 'i'), new RegExp(content, 'i')]);
await captureBoth(page, 'comms-admin-notice-detail-success');
await finishSpine(browser, result, 'noticeSpineWalk');
