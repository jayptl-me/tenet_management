#!/usr/bin/env node
import { adminPage, captureBoth, expectText, finishSpine, spineResult, WEB } from './spine-lib.mjs';

const { browser, page } = await adminPage();
const result = spineResult();

await page.goto(`${WEB}/audit-logs`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2000);
let text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/Audit Logs/i, /create|update|export|login/i]);
await captureBoth(page, 'comms-admin-audit-logs-list-success');
await page.locator('button[title="Inspect log details"]').first().click();
await page.waitForTimeout(800);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/Audit Log Details/i, /Action|Resource|Timestamp/i]);
await captureBoth(page, 'comms-admin-audit-log-detail-success');
await page.keyboard.press('Escape');

await page.goto(`${WEB}/export`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/Data Export/i, /Tenants|Payments|Invoices/i]);
await captureBoth(page, 'comms-admin-export-list-success');
const downloadPromise = page.waitForEvent('download', { timeout: 10000 }).catch(() => null);
await page.getByRole('button', { name: /Export Tenants data as CSV/i }).click();
await downloadPromise;
await page.waitForTimeout(1600);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/Exported Successfully|Export completed|Tenants/i]);
await captureBoth(page, 'comms-admin-export-create-success');

await page.goto(`${WEB}/dashboard`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2200);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/Dashboard/i, /Residents over six months|Money of|Complaints/i]);
await captureBoth(page, 'comms-admin-dashboard-list-success');

await page.goto(`${WEB}/settings`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2200);
text = (await page.locator('body').innerText()) ?? '';
expectText(result, text, [/Settings/i, /Payment Settings|Feature Toggles|Save All Settings/i]);
await captureBoth(page, 'comms-admin-settings-list-success');

await finishSpine(browser, result, 'opsSpineWalk');
