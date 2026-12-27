#!/usr/bin/env node
/* Capture every resident portal screen against the pinned build. */
import {
  captureBothModes,
  chromium,
  finishPortal,
  portalLoginState,
  portalResult,
} from './portal-edge-lib.mjs';
import { resolveAuditConfig } from './config.mjs';

const sizeTag = process.env.PORTAL_CAPTURE_WIDTH === '390' ? 'phone-' : '';
const API = resolveAuditConfig().apiBaseUrl;

async function tenantApi(path) {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'rahul@example.com', password: 'password123' }),
  });
  const loginBody = await login.json().catch(() => ({}));
  if (!login.ok) throw new Error(`tenant login: HTTP ${login.status}`);
  const token = loginBody.data?.accessToken;
  const res = await fetch(`${API}/${path}`, { headers: { authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return body.data ?? body;
}

function rowId(row) {
  return row?._id?.toString() ?? row?.id?.toString() ?? '';
}

async function detailRoutes() {
  const routes = [];
  const failures = [];

  try {
    const invoices = await tenantApi('invoices/my').catch(() => []);
    const invoiceRows = Array.isArray(invoices) ? invoices : [];
    const invoice =
      invoiceRows.find((row) => row.invoiceNumber === 'INV-202612-006') ??
      invoiceRows.find((row) => row.month === '2026-12') ??
      invoiceRows[0];
    const invoiceId = rowId(invoice);
    if (!invoiceId) throw new Error('no populated invoice row');
    routes.push(['invoice-detail', `/tenant/invoices/${invoiceId}`]);
  } catch (error) {
    failures.push(
      `invoice-detail-failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  try {
    const complaints = await tenantApi('complaints/my').catch(() => []);
    const complaintRows = Array.isArray(complaints) ? complaints : [];
    const complaint = complaintRows[0];
    const complaintId = rowId(complaint);
    if (!complaintId) throw new Error('no populated complaint row');
    routes.push(['complaint-detail', `/tenant/complaints/${complaintId}`]);
  } catch (error) {
    failures.push(
      `complaint-detail-failed: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  return { routes, failures };
}

const staticRoutes = [
  ['home', '/tenant'],
  ['invoices', '/tenant/invoices'],
  ['dues', '/tenant/dues'],
  ['payments', '/tenant/payments'],
  ['visitors', '/tenant/visitors'],
  ['more', '/tenant/more'],
  ['complaints', '/tenant/complaints'],
  ['meals', '/tenant/meals'],
  ['laundry', '/tenant/laundry'],
  ['washing-machines', '/tenant/washing-machines'],
  ['notices', '/tenant/notices'],
  ['profile', '/tenant/profile'],
  ['services', '/tenant/services'],
  ['electricity', '/tenant/electricity'],
  ['leaves', '/tenant/leaves'],
  ['attendance', '/tenant/attendance'],
  ['room', '/tenant/room'],
  ['settings', '/tenant/settings'],
  ['notifications', '/tenant/notifications'],
];

const browser = await chromium.launch({ headless: true });
const result = portalResult();
try {
  const state = await portalLoginState(browser);
  const detail = await detailRoutes();
  result.failed += detail.failures.length;
  result.notes.push(...detail.failures);
  const routes = [...staticRoutes, ...detail.routes];
  for (const [slug, path] of routes) {
    const captureName = `batch-tenant-${sizeTag}${slug}`;
    try {
      await captureBothModes(browser, state, path, captureName);
      result.passed += 2;
      console.log(`captured ${captureName}`);
    } catch (error) {
      result.failed += 1;
      result.notes.push(`${slug}: ${error instanceof Error ? error.message : String(error)}`);
      console.error(
        `FAILED ${captureName}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
} finally {
  await finishPortal(browser, result, 'tenantPortalCapture');
}
