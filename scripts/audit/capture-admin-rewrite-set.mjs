#!/usr/bin/env node
/* Capture the populated admin screens whose copy was rewritten, using the
 * shared pinned-build receipt and rendered-copy assertions. */
import { adminPage, apiData, captureBoth, loginToken, WEB } from './spine-lib.mjs';

const modules = [
  ['attendance', 'attendance'],
  ['tenants', 'tenants'],
  ['assets', 'assets'],
  ['washing-machines', 'washing-machines'],
  ['electricity', 'electricity'],
  ['rooms', 'rooms'],
  ['laundry', 'laundry-slots'],
  ['visitors', 'visitors'],
  ['floors', 'floors'],
  ['guardians', 'guardians'],
  ['services', 'services'],
  ['meals', 'meals/feedback'],
  ['menus', 'menus'],
  ['notices', 'notices'],
  ['complaints', 'complaints'],
  ['enquiries', 'enquiries'],
  ['leaves', 'leaves'],
  ['payments', 'payments'],
  ['invoices', 'invoices'],
  ['notifications', 'notifications'],
];

function rowsOf(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.rows)) return data.rows;
  return [];
}

const token = await loginToken();
const { browser, page } = await adminPage();
const failures = [];
let shots = 0;

async function go(name, path) {
  try {
    await page.goto(`${WEB}${path}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);
    const before = shots;
    await captureBoth(page, name);
    shots += 2;
    if (shots === before) throw new Error('capture did not write');
    console.log(`captured ${name}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push({ name, path, message });
    console.error(`FAILED ${name}: ${message}`);
  }
}

await go('batch-admin-dashboard', '/dashboard');

for (const [route, endpoint] of modules) {
  let rows = [];
  try {
    rows = rowsOf(await apiData(token, `${endpoint}?limit=20`));
  } catch (error) {
    failures.push({
      name: route,
      path: endpoint,
      message: error instanceof Error ? error.message : String(error),
    });
  }
  let row = rows[0];
  const rowId = row?._id ?? row?.id;
  if (route === 'rooms') row = rows.find((item) => /^R\d\d$/.test(item.roomNumber ?? '')) ?? row;
  if (route === 'meals') row = rows.find((item) => item.tenantId) ?? row;

  await go(`batch-admin-${route}-list`, `/${route}`);
  if (rowId) await go(`batch-admin-${route}-detail`, `/${route}/${rowId}`);
  else failures.push({ name: `${route}-detail`, path: endpoint, message: 'no populated row' });
  await go(`batch-admin-${route}-new`, `/${route}/new`);
  if (rowId) await go(`batch-admin-${route}-edit`, `/${route}/${rowId}/edit`);
}

for (const [name, path] of [
  ['audit-logs', '/audit-logs'],
  ['export', '/export'],
  ['settings', '/settings'],
]) {
  await go(`batch-admin-${name}`, path);
}

console.log(JSON.stringify({ shots, failures }, null, 2));
await browser.close();
if (failures.length) process.exit(1);
