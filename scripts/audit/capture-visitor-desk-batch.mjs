#!/usr/bin/env node
/* Capture the visitor desk queue and checked-out states against the pinned build. */
import { adminPage, apiData, captureBoth, loginToken, WEB } from './spine-lib.mjs';

const token = await loginToken();
const { browser, page } = await adminPage();
const failures = [];

async function go(name, path) {
  try {
    await page.goto(`${WEB}${path}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);
    await captureBoth(page, name);
    console.log(`captured ${name}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push({ name, message });
    console.error(`FAILED ${name}: ${message}`);
  }
}

await go('batch-visitor-desk-queue', '/visitors?status=expected');
await go('batch-visitor-desk-on-site', '/visitors?status=arrived');
await go('batch-visitor-desk-check-out', '/visitors?status=departed');
const departed = await apiData(token, 'visitors?status=departed&limit=1').catch(() => []);
if (Array.isArray(departed) && departed[0]?._id) {
  await go('batch-visitor-check-out-detail', `/visitors/${departed[0]._id}`);
} else {
  failures.push({ name: 'batch-visitor-check-out-detail', message: 'no departed visitor' });
}
console.log(JSON.stringify({ failures }, null, 2));
await browser.close();
if (failures.length) process.exit(1);
