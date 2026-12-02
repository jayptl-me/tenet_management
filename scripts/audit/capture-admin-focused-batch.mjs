#!/usr/bin/env node
/* Capture only the admin modules changed in the current certification round. */
import { adminPage, apiData, captureBoth, loginToken, WEB } from './spine-lib.mjs';

const modules = process.env.ADMIN_MODULES?.split(',').filter(Boolean) ?? ['visitors'];

function rowsOf(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.rows)) return data.rows;
  return [];
}

const endpoints = {
  visitors: 'visitors',
  guardians: 'guardians',
  electricity: 'electricity?status=draft',
};

const token = await loginToken();
const { browser, page } = await adminPage();
const failures = [];
let shots = 0;

async function go(name, path) {
  try {
    await page.goto(`${WEB}${path}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);
    await captureBoth(page, name);
    shots += 2;
    console.log(`captured ${name}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push({ name, path, message });
    console.error(`FAILED ${name}: ${message}`);
  }
}

for (const route of modules) {
  const endpoint = endpoints[route] ?? route;
  let row;
  try {
    const joiner = endpoint.includes('?') ? '&' : '?';
    row = rowsOf(await apiData(token, `${endpoint}${joiner}limit=20`))[0];
  } catch (error) {
    failures.push({
      name: route,
      path: endpoint,
      message: error instanceof Error ? error.message : String(error),
    });
  }
  await go(`batch-admin-${route}-list`, `/${route}`);
  const rowId = row?._id ?? row?.id;
  if (rowId) await go(`batch-admin-${route}-detail`, `/${route}/${rowId}`);
  else failures.push({ name: `${route}-detail`, path: endpoint, message: 'no populated row' });
  await go(`batch-admin-${route}-new`, `/${route}/new`);
  if (rowId) await go(`batch-admin-${route}-edit`, `/${route}/${rowId}/edit`);
}

console.log(JSON.stringify({ shots, failures }, null, 2));
await browser.close();
if (failures.length) process.exit(1);
