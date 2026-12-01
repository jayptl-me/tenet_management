#!/usr/bin/env node
/* Capture the Money vertical on the running local admin app, light and dark. */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(new URL('../../apps/web/package.json', import.meta.url))(
  '@playwright/test',
);

const API = process.env.API_BASE_URL ?? 'http://localhost:8000/api/v1';
const WEB = process.env.WEB_BASE_URL ?? 'http://localhost:3000';
const OUT = process.env.CAPTURE_DIR ?? 'docs/audit/captures/2026-12-01';
mkdirSync(OUT, { recursive: true });

const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@pgmanagement.local';
const adminPassword = process.env.ADMIN_PASSWORD ?? 'Admin@123456';

async function api(path, token) {
  const res = await fetch(`${API}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return body.data ?? body;
}

async function loginToken() {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: adminEmail, password: adminPassword }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`login: HTTP ${res.status}`);
  return body.data.accessToken;
}

async function shot(page, name, mode) {
  await page.evaluate((m) => {
    document.documentElement.setAttribute('data-mode', m);
    localStorage.setItem('tenet-theme', JSON.stringify({ preset: 'saas', mode: m }));
  }, mode);
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${OUT}/${name}-${mode}.png`, fullPage: false });
}

async function captureBoth(page, name) {
  await shot(page, name, 'light');
  await shot(page, name, 'dark');
}

async function openAndCapture(page, path, name, waitText) {
  await page.goto(`${WEB}${path}`, { waitUntil: 'domcontentloaded' });
  if (waitText)
    await page
      .getByText(new RegExp(waitText, 'i'))
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => {});
  await page.waitForTimeout(900);
  await captureBoth(page, name);
}

const token = await loginToken();
const firstId = async (resource) => {
  const rows = await api(`${resource}?limit=1`, token);
  return Array.isArray(rows) ? rows[0]?._id : (rows?.data?.[0]?._id ?? rows?.[0]?._id);
};

const ids = {
  invoices: await firstId('invoices'),
  payments: await firstId('payments'),
  electricity: await firstId('electricity'),
  assets: await firstId('assets'),
};

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? '/home/ubuntu/.local/bin/google-chrome',
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
page.setDefaultTimeout(10000);
await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
await captureBoth(page, 'money-admin-login');
await page.fill('input#email', adminEmail);
await page.fill('input#password', adminPassword);
await page.click('button[type="submit"]');
await page.waitForURL(/dashboard/, { timeout: 15000 });
await page.waitForTimeout(1000);

const routes = [
  ['/invoices', 'money-admin-invoices-list', 'Invoices'],
  [`/invoices/${ids.invoices}`, 'money-admin-invoice-detail', 'Invoice'],
  ['/invoices/new', 'money-admin-invoice-new-form', 'Invoice'],
  ['/payments', 'money-admin-payments-list', 'Payments'],
  [`/payments/${ids.payments}`, 'money-admin-payment-detail', 'Payment'],
  ['/payments/new', 'money-admin-payment-new-form', 'payment'],
  ['/electricity', 'money-admin-electricity-list', 'Electricity'],
  [`/electricity/${ids.electricity}`, 'money-admin-electricity-detail', 'Electricity'],
  ['/electricity/new', 'money-admin-electricity-new-form', 'Electricity'],
  ['/assets', 'money-admin-assets-list', 'Assets'],
  [`/assets/${ids.assets}`, 'money-admin-asset-detail', 'Asset'],
  ['/assets/new', 'money-admin-asset-new-form', 'Asset'],
];

for (const [path, name, waitText] of routes) {
  if (path.includes('undefined')) continue;
  await openAndCapture(page, path, name, waitText);
}

// Error and impossible states that do not require mutating data.
await openAndCapture(
  page,
  '/invoices/not-a-real-invoice',
  'money-admin-invoice-detail-error',
  'not found|error|Invoice',
);
await openAndCapture(
  page,
  '/payments/not-a-real-payment',
  'money-admin-payment-detail-error',
  'not found|error|Payment',
);
await openAndCapture(
  page,
  '/electricity/not-a-real-bill',
  'money-admin-electricity-detail-error',
  'not found|error|Electricity',
);
await openAndCapture(
  page,
  '/assets/not-a-real-asset',
  'money-admin-asset-detail-error',
  'not found|error|Asset',
);

// Client validation error proof on the two money write forms.
await page.goto(`${WEB}/invoices/new`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1000);
await page
  .locator('button[type="submit"]')
  .last()
  .click()
  .catch(() => {});
await page.waitForTimeout(500);
await captureBoth(page, 'money-admin-invoice-new-validation-error');

await page.goto(`${WEB}/payments/new`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1000);
await page
  .locator('button[type="submit"]')
  .last()
  .click()
  .catch(() => {});
await page.waitForTimeout(500);
await captureBoth(page, 'money-admin-payment-new-validation-error');
await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
await page.waitForTimeout(250);
await captureBoth(page, 'money-admin-payment-new-validation-error-bottom');

// Create success: pick the first server-open invoice, select its resident in
// the real form, let the server balance fill the amount, record the offline
// collection and capture the detail the server returns.
const openInvoices = await api('invoices?status=sent&limit=1', token);
const openInvoice = Array.isArray(openInvoices) ? openInvoices[0] : null;
let createWalk = { attempted: false, passed: 0, failed: 0, reason: 'no open sent invoice' };
if (openInvoice) {
  createWalk = { attempted: true, passed: 0, failed: 0, reason: '' };
  const tenantName = openInvoice.tenantId?.userId?.name;
  await page.goto(`${WEB}/payments/new`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  await page.getByText('Search tenant by name or room...').click();
  await page.getByText(new RegExp(tenantName)).first().click();
  await page.waitForTimeout(1200);
  await page.getByText(new RegExp(openInvoice.invoiceNumber)).first().click();
  await page.waitForTimeout(1000);
  const amount = Number(await page.locator('input[type="number"]').inputValue());
  if (amount > 0) createWalk.passed += 1;
  else createWalk.failed += 1;
  await captureBoth(page, 'money-admin-payment-create-filled');
  await page.getByRole('button', { name: /Record Payment/ }).click();
  await page.waitForURL(/\/payments\/[a-f0-9]+/i, { timeout: 15000 });
  await page.waitForTimeout(1000);
  if (/\/payments\/[a-f0-9]+/i.test(page.url())) createWalk.passed += 1;
  else createWalk.failed += 1;
  const bodyText = (await page.locator('body').textContent()) ?? '';
  if (/Payment Details/i.test(bodyText) && /Paid/i.test(bodyText)) createWalk.passed += 1;
  else createWalk.failed += 1;
  await captureBoth(page, 'money-admin-payment-create-success');
}

// Invoice create success: find a resident and billing month for which the
// server reports no invoice, let the resident's rent seed the line item, issue
// the invoice through the real form and land on the created record.
function addMonth(month, offset) {
  const [year, mon] = month.split('-').map(Number);
  const d = new Date(year, mon - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function currentBillingMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const activeTenants = await api('tenants?isActive=true&limit=20', token);
let invoiceTarget = null;
if (Array.isArray(activeTenants)) {
  for (let offset = 0; offset < 8 && !invoiceTarget; offset += 1) {
    const month = addMonth(currentBillingMonth(), offset);
    for (const tenant of activeTenants) {
      const existing = await api(`invoices?tenantId=${tenant._id}&month=${month}&limit=1`, token);
      if (Array.isArray(existing) && existing.length === 0) {
        invoiceTarget = { tenant, month };
        break;
      }
    }
  }
}
let createdInvoicePath = '';
let createdInvoiceId = '';
let invoiceCreateWalk = {
  attempted: false,
  passed: 0,
  failed: 0,
  reason: 'no free tenant/month pair',
};
if (invoiceTarget) {
  invoiceCreateWalk = { attempted: true, passed: 0, failed: 0, reason: '' };
  const tenantName = invoiceTarget.tenant.userId?.name ?? invoiceTarget.tenant.user?.name;
  await page.goto(`${WEB}/invoices/new`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  await page.getByText('Select an active tenant...').click();
  await page.getByText(new RegExp(tenantName)).first().click();
  await page.getByPlaceholder('YYYY-MM').fill(invoiceTarget.month);
  await page.waitForTimeout(1500);
  const lineDescriptions = await page
    .locator('input[placeholder*="Description"]')
    .evaluateAll((nodes) => nodes.map((node) => node.value));
  if (lineDescriptions.some((value) => value.includes(invoiceTarget.month)))
    invoiceCreateWalk.passed += 1;
  else invoiceCreateWalk.failed += 1;
  await captureBoth(page, 'money-admin-invoice-create-filled');
  await page.route('**/api/v1/invoices/generate-single', async (route) => {
    const response = await route.fetch();
    await new Promise((resolve) => setTimeout(resolve, 1800));
    await route.fulfill({ response });
  });
  await page.getByRole('button', { name: /Issue Invoice/ }).click();
  await page.waitForTimeout(250);
  const submitBusy = await page
    .getByRole('button', { name: /Issue Invoice/ })
    .isDisabled()
    .catch(() => false);
  if (submitBusy) invoiceCreateWalk.passed += 1;
  else invoiceCreateWalk.failed += 1;
  await captureBoth(page, 'money-admin-invoice-create-loading');
  await page.waitForURL(/\/invoices\/[a-f0-9]+/i, { timeout: 15000 });
  await page.waitForTimeout(1000);
  createdInvoicePath = new URL(page.url()).pathname;
  createdInvoiceId = createdInvoicePath.split('/').pop() ?? '';
  if (/\/invoices\/[a-f0-9]+/i.test(page.url())) invoiceCreateWalk.passed += 1;
  else invoiceCreateWalk.failed += 1;
  const invoiceBodyText = (await page.locator('body').textContent()) ?? '';
  if (
    /Invoice/i.test(invoiceBodyText) &&
    /draft/i.test(invoiceBodyText) &&
    /Send invoice/i.test(invoiceBodyText)
  )
    invoiceCreateWalk.passed += 1;
  else invoiceCreateWalk.failed += 1;
  await captureBoth(page, 'money-admin-invoice-create-success');

  // Impossible create: the same resident and month cannot receive a second
  // invoice. The form must say so and link the existing record instead of
  // offering a write that the server will refuse.
  await page.goto(`${WEB}/invoices/new`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  await page.getByText('Select an active tenant...').click();
  await page.getByText(new RegExp(tenantName)).first().click();
  await page.getByPlaceholder('YYYY-MM').fill(invoiceTarget.month);
  await page.waitForTimeout(1500);
  const duplicateText = (await page.locator('body').textContent()) ?? '';
  if (/already has an invoice/i.test(duplicateText)) invoiceCreateWalk.passed += 1;
  else invoiceCreateWalk.failed += 1;
  await captureBoth(page, 'money-admin-invoice-create-impossible-duplicate');

  // Draft-to-sent transition: return to the invoice the server created and
  // send it through the detail action. This is the resident-facing boundary:
  // before it the bill is office draft; after it the resident may pay it.
  if (createdInvoicePath) {
    await page.goto(`${WEB}${createdInvoicePath}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1000);
    await captureBoth(page, 'money-admin-invoice-send-draft-before');
    await page.getByRole('button', { name: /Send invoice/i }).click();
    await page.waitForTimeout(1600);
    const sentText = (await page.locator('body').textContent()) ?? '';
    if (/Invoice sent/i.test(sentText) && /sent/i.test(sentText)) invoiceCreateWalk.passed += 1;
    else invoiceCreateWalk.failed += 1;
    await captureBoth(page, 'money-admin-invoice-send-success');
  }
}

// Payment edit flow: a system-created pending obligation linked to the invoice
// above is edited only in its notes. Loading, dirty/partial, save success,
// missing-record error, and paid-lock impossible states are separate captures.
let paymentEditWalk = {
  attempted: false,
  passed: 0,
  failed: 0,
  reason: '',
};
const pendingPayments = createdInvoiceId
  ? await api('payments?status=pending&limit=50', token).catch(() => [])
  : [];
const paymentEditTarget = (Array.isArray(pendingPayments) ? pendingPayments : []).find((row) => {
  const linked = row?.invoiceId;
  const linkedId = typeof linked === 'string' ? linked : (linked?._id ?? '');
  return String(linkedId) === createdInvoiceId;
});

if (paymentEditTarget?._id) {
  paymentEditWalk.attempted = true;
  const editId = String(paymentEditTarget._id);
  let holdFirstPaymentRead = true;
  await page.route(`**/api/v1/payments/${editId}`, async (route) => {
    if (route.request().method() === 'GET' && holdFirstPaymentRead) {
      holdFirstPaymentRead = false;
      const response = await route.fetch();
      await new Promise((resolve) => setTimeout(resolve, 2400));
      await route.fulfill({ response });
      return;
    }
    await route.continue();
  });

  await page.goto(`${WEB}/payments/${editId}/edit`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await captureBoth(page, 'money-admin-payment-edit-loading');
  await page.getByLabel(/Notes/i).waitFor({ timeout: 10000 });
  const editNote = `Audit edit walk 2026-12-01 ${Date.now()}`;
  await page.getByLabel(/Notes/i).fill(editNote);
  await captureBoth(page, 'money-admin-payment-edit-partial');
  await page.getByRole('button', { name: /Save Changes/i }).click();
  await page.waitForURL(new RegExp(`/payments/${editId}$`), { timeout: 15000 });
  await page.waitForTimeout(1000);
  const editedText = (await page.locator('body').textContent()) ?? '';
  if (editedText.includes(editNote)) paymentEditWalk.passed += 1;
  else paymentEditWalk.failed += 1;
  await captureBoth(page, 'money-admin-payment-edit-success');

  await page.goto(`${WEB}/payments/aaaaaaaaaaaaaaaaaaaaaaaa/edit`, {
    waitUntil: 'domcontentloaded',
  });
  await page.waitForTimeout(1400);
  const missingText = (await page.locator('body').textContent()) ?? '';
  if (/not found|failed|error/i.test(missingText)) paymentEditWalk.passed += 1;
  else paymentEditWalk.failed += 1;
  await captureBoth(page, 'money-admin-payment-edit-error-missing');

  const paidRows = await api('payments?status=paid&limit=1', token).catch(() => []);
  const paidId = Array.isArray(paidRows) ? paidRows[0]?._id : null;
  if (paidId) {
    await page.goto(`${WEB}/payments/${paidId}/edit`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1400);
    const lockedText = (await page.locator('body').textContent()) ?? '';
    if (/marked paid and cannot be edited/i.test(lockedText)) paymentEditWalk.passed += 1;
    else paymentEditWalk.failed += 1;
    await captureBoth(page, 'money-admin-payment-edit-impossible-paid-locked');
  } else {
    paymentEditWalk.failed += 1;
    paymentEditWalk.reason = 'no paid payment for locked-state proof';
  }
} else {
  paymentEditWalk.reason = 'no pending payment linked to the created invoice';
}

console.log(
  JSON.stringify(
    {
      ok: createWalk.failed === 0 && invoiceCreateWalk.failed === 0,
      ids,
      captures: routes.length * 2 + 40,
      createWalk,
      invoiceCreateWalk,
      paymentEditWalk,
    },
    null,
    2,
  ),
);
await browser.close();
if (createWalk.attempted && createWalk.failed > 0) process.exit(1);
if (invoiceCreateWalk.attempted && invoiceCreateWalk.failed > 0) process.exit(1);
if (paymentEditWalk.attempted && paymentEditWalk.failed > 0) process.exit(1);
