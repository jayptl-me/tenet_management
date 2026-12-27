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
const detailIds = {};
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
  if (rowId) {
    detailIds[route] = rowId;
    await go(`batch-admin-${route}-detail`, `/${route}/${rowId}`);
  } else failures.push({ name: `${route}-detail`, path: endpoint, message: 'no populated row' });
  await go(`batch-admin-${route}-new`, `/${route}/new`);
  if (rowId) await go(`batch-admin-${route}-edit`, `/${route}/${rowId}/edit`);
}

async function captureReasonModal(route, buttonName, captureName) {
  let rowId = detailIds[route];
  if (route === 'rooms') {
    const rows = rowsOf(await apiData(token, 'rooms?limit=50'));
    const activeVacant = rows.find(
      (row) => row.isActive !== false && !(row.beds ?? []).some((bed) => bed.isOccupied),
    );
    rowId = activeVacant?._id ?? activeVacant?.id ?? rowId;
  }
  const path = rowId ? `/${route}/${rowId}` : `/${route}`;
  if (!rowId) {
    failures.push({
      name: captureName,
      path,
      message: 'no populated row for archive confirmation',
    });
    return;
  }
  try {
    await page.goto(`${WEB}${path}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);
    await page.getByRole('button', { name: buttonName }).first().click();
    await page.waitForSelector('#confirm-modal-reason', { timeout: 6000 });
    await captureBoth(page, captureName);
    shots += 2;
    console.log(`captured ${captureName}`);
    await page.keyboard.press('Escape');
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push({ name: captureName, path, message });
    console.error(`FAILED ${captureName}: ${message}`);
  }
}

if (modules.includes('rooms')) {
  await captureReasonModal('rooms', /^Take it out of service$/, 'batch-admin-rooms-archive-reason');
}
if (modules.includes('tenants')) {
  await captureReasonModal('tenants', /^Archive resident$/, 'batch-admin-tenants-archive-reason');
}

async function captureElectricityEvidence() {
  const rowId = detailIds.electricity;
  const path = rowId ? `/electricity/${rowId}` : '/electricity';
  const captureName = 'batch-admin-electricity-evidence';
  if (!rowId) {
    failures.push({ name: captureName, path, message: 'no populated electricity row' });
    return;
  }
  try {
    await page.goto(`${WEB}${path}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1800);
    await page.getByText('Earlier bill files', { exact: true }).scrollIntoViewIfNeeded();
    await page.waitForTimeout(500);
    await captureBoth(page, captureName);
    shots += 2;
    console.log(`captured ${captureName}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    failures.push({ name: captureName, path, message });
    console.error(`FAILED ${captureName}: ${message}`);
  }
}

if (modules.includes('electricity')) {
  await captureElectricityEvidence();
  await captureReasonModal(
    'electricity',
    /^Clear link$/,
    'batch-admin-electricity-clear-image-reason',
  );
}

console.log(JSON.stringify({ shots, failures }, null, 2));
await browser.close();
if (failures.length) process.exit(1);
