#!/usr/bin/env node
import {
  adminPage,
  apiData,
  captureBoth,
  finishSpine,
  loginToken,
  spineResult,
} from './spine-lib.mjs';

const result = spineResult();
const check = (name, ok, notes = '') => {
  if (ok) result.passed++;
  else {
    result.failed++;
    result.notes.push(`${name}: ${notes}`);
  }
};
const bodyText = (page) =>
  page
    .locator('body')
    .innerText()
    .catch(() => '');
const token = await loginToken();
const rooms = await apiData(token, 'rooms?limit=100&isActive=true');
const room = rooms.find((r) => (r.beds ?? []).some((b) => !b.isOccupied));
const bed = (room?.beds ?? []).find((b) => !b.isOccupied)?.bedId;
if (!room || !bed) throw new Error('need vacant room bed');
const stamp = Date.now();
const email = `edge.tenant.${stamp}@example.com`;
const phone = `+9100${'10'}${String(String(stamp).slice(-8)).slice(-6).padStart(6, '0')}`;
const qs = new URLSearchParams({ name: 'Edge Tenant', email, phone, roomId: room._id, bedId: bed });
const { browser, page } = await adminPage();

// Loading: a valid create is held pending before the server can answer.
await page.route('**/api/v1/tenants', async (route) => {
  if (route.request().method() === 'POST') {
    await new Promise((resolve) => setTimeout(resolve, 10000));
    await route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: { message: 'late loading probe failure' } }),
    });
  } else await route.continue();
});
await page.goto(`http://localhost:3000/tenants/new?${qs}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3200);
await page.getByRole('button', { name: /Save Tenant/i }).click();
await page.waitForTimeout(1000);
let text = await bodyText(page);
check(
  'tenant-create-loading-visible',
  page.url().includes('/tenants/new') && !/Application error/.test(text),
  `${page.url()}\n${text.slice(0, 700)}`,
);
await captureBoth(page, 'people-admin-tenants-create-loading');
await page.unrouteAll({ behavior: 'ignoreErrors' });

// Real server error: duplicate email is returned and kept on the form.
const duplicateQs = new URLSearchParams({
  name: 'Edge Duplicate Tenant',
  email: 'rahul@example.com',
  phone,
  roomId: room._id,
  bedId: bed,
});
await page.goto(`http://localhost:3000/tenants/new?${duplicateQs}`, {
  waitUntil: 'domcontentloaded',
});
await page.waitForTimeout(3200);
await page.getByRole('button', { name: /Save Tenant/i }).click();
await page.waitForTimeout(3600);
text = await bodyText(page);
check(
  'tenant-create-error-visible',
  page.url().includes('/tenants/new') && /email already exists|duplicate/i.test(text),
  `${page.url()}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'people-admin-tenants-create-error');

// Impossible input: rent below the product minimum is visibly blocked before a write.
await page.goto(`http://localhost:3000/tenants/new?${qs}`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3200);
await page.getByLabel(/Monthly rent/i).fill('0');
await page.getByRole('button', { name: /Save Tenant/i }).click();
await page.waitForTimeout(1800);
text = await bodyText(page);
check(
  'tenant-create-impossible-visible',
  page.url().includes('/tenants/new') && /Monthly rent must be at least/i.test(text),
  `${page.url()}\n${text.slice(0, 900)}`,
);
await captureBoth(page, 'people-admin-tenants-create-impossible');
await finishSpine(browser, result, 'tenantsCreateEdgeWalk');
