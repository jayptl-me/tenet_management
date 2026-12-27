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
const body = `Water supply maintenance body ${stamp}`;

await page.goto(`${WEB}/notifications?tab=compose`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await page.getByLabel(/^Title$/i).fill(title);
await page.getByLabel(/^Message$/i).fill(body);
const push = page.getByLabel(/Send push notification via ntfy\.sh/i);
if (await push.isChecked()) await push.click();
await captureBoth(page, 'comms-admin-notification-create-filled');
await page.getByRole('button', { name: /Send Notification/i }).click();
await page.waitForTimeout(2500);
let text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/Sent\. The server delivered|Sent Successfully/i]);
await captureBoth(page, 'comms-admin-notification-create-success-compose');

let rows = await apiData(token, 'notifications?limit=100');
if (!Array.isArray(rows)) rows = [];
const notice = rows.find((row) => String(row.title ?? '') === title);
const noticeId = notice?._id ?? notice?.id;
if (!noticeId) throw new Error('notification missing after create');

await page.goto(`${WEB}/notifications?tab=history`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/notification/i, new RegExp(title, 'i')]);
await captureBoth(page, 'comms-admin-notifications-list-success');

await page.goto(`${WEB}/notifications/${noticeId}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [new RegExp(title, 'i'), new RegExp(body, 'i')]);
await captureBoth(page, 'comms-admin-notification-detail-success');
await finishSpine(browser, result, 'notificationSpineWalk');
