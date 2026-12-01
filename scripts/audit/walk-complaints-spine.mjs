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
const title = `Audit spine complaint ${stamp}`;
const description = `Audit spine complaint detail ${stamp}`;
const categories = [
  ['wifi', 'Wi-Fi'],
  ['water', 'Water'],
  ['electricity', 'Electricity'],
  ['food_quality', 'Food Quality'],
  ['cleaning_room', 'Cleaning - Room'],
  ['cleaning_washroom', 'Cleaning - Washroom'],
  ['washing_machine', 'Washing Machine'],
  ['fridge', 'Fridge'],
  ['lights', 'Lights'],
  ['noise', 'Noise'],
  ['other', 'Other'],
];
const categoryLabel = categories[Math.floor(Date.now() / 60000) % categories.length][1];

await page.goto(`${WEB}/complaints/new`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await page.getByRole('button', { name: /^Tenant$/i }).click();
await page.getByRole('option').first().click();
await page.waitForTimeout(1200);
await page.getByRole('combobox', { name: /^Category$/i }).click();
await page.getByRole('option', { name: categoryLabel, exact: true }).click();
await page.getByLabel(/^Title$/i).fill(title);
await page.getByLabel(/^Description$/i).fill(description);
await captureBoth(page, 'comms-admin-complaint-create-filled');
await page.getByRole('button', { name: /Submit Complaint/i }).click();
await page.waitForURL(/\/complaints\/[a-f\d]{24}$/i, { timeout: 15000 });
await page.waitForTimeout(1800);
let text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [new RegExp(title, 'i'), /open|medium|other/i]);
await captureBoth(page, 'comms-admin-complaint-create-success-detail');

let rows = await apiData(token, 'complaints?limit=100');
if (!Array.isArray(rows)) rows = [];
const complaint = rows.find((row) => String(row.title ?? '') === title);
if (!complaint?._id) throw new Error('complaint missing after create');

await page.goto(`${WEB}/complaints`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/Complaint/i, new RegExp(title, 'i')]);
await captureBoth(page, 'comms-admin-complaints-list-success');

await page.goto(`${WEB}/complaints/${complaint._id}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [new RegExp(title, 'i'), new RegExp(description, 'i')]);
await captureBoth(page, 'comms-admin-complaint-detail-success');
await finishSpine(browser, result, 'complaintSpineWalk');
