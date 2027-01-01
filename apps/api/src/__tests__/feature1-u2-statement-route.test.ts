/**
 * L-87 fix-back B1: the statement ROUTE must hand StatementPdf the totals
 * the service computed — including `draftInvoices` (D2 labelled exclusions).
 *
 * The service/PDF unit test constructs the statement directly from
 * `statementTotals()` and therefore cannot see the route dropping a field
 * when it rebuilds the totals literal by hand. This suite drives the real
 * route with ReactPDF's renderToBuffer captured, and asserts on the exact
 * statement object the route hands to the PDF component: removing the
 * `draftInvoices` passthrough from the route makes this test red.
 */
import { describe, it, expect, vi } from 'vitest';

const captured = vi.hoisted(() => ({ statement: undefined as unknown }));

vi.mock('@react-pdf/renderer', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const renderToBuffer = async (el: { props?: { statement?: unknown } }) => {
    captured.statement = el?.props?.statement;
    return Buffer.from('%PDF-1.4 fake');
  };
  return {
    ...actual,
    renderToBuffer,
    default: {
      ...(actual.default as Record<string, unknown>),
      renderToBuffer,
    },
  };
});

import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import tenantRoutes from '../routes/tenants.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/tenants', tenantRoutes);
app.route('/', api);

async function req(
  method: string,
  path: string,
  token: string,
): Promise<{ status: number; text: string }> {
  const res = await app.request(path, {
    method,
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: res.status, text: await res.text() };
}

const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

let counter = 0;
function stamp(): string {
  counter += 1;
  return `${Date.now()}${counter}`;
}

async function seedTenantWithInvoices() {
  const n = stamp();
  const adminUser = await userCreate({
    name: 'Statement Admin',
    email: `stmt-admin-${n}@example.com`,
    phone: `+9100${'10'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'admin',
    isActive: true,
  });
  const adminToken = await signAccessToken({ sub: String(adminUser._id), role: 'admin' });
  const user = await userCreate({
    name: 'Statement Resident',
    email: `stmt-resident-${n}@example.com`,
    phone: `+9100${'11'}${String(n.slice(-8)).slice(-6).padStart(6, '0')}`,
    passwordHash: 'x',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: new mongoose.Types.ObjectId().toHexString(),
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 9000,
    depositPaid: 9000,
    isActive: true,
  });
  const tenantToken = await signAccessToken({ sub: String(user._id), role: 'tenant' });
  await invoiceCreate({
    invoiceNumber: `INV-202602-${n.slice(-3)}`,
    tenantId: tenant._id,
    month: '2026-02',
    lineItems: [{ description: 'Room Rent', amount: 9000, type: 'rent' }],
    rentAmount: 9000,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 9000,
    status: 'sent',
    dueDate: new Date('2026-02-05T00:00:00.000Z'),
  });
  await invoiceCreate({
    invoiceNumber: `INV-202603-${n.slice(-3)}`,
    tenantId: tenant._id,
    month: '2026-03',
    lineItems: [{ description: 'Room Rent', amount: 5000, type: 'rent' }],
    rentAmount: 5000,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 5000,
    status: 'draft',
    dueDate: new Date('2026-03-05T00:00:00.000Z'),
  });
  return { tenantId: String(tenant._id), adminToken, tenantToken };
}

describe('Statement route totals wiring (L-87 B1)', () => {
  it('hands StatementPdf totals that carry draftInvoices for the admin statement', async () => {
    const { tenantId, adminToken } = await seedTenantWithInvoices();

    const res = await req('GET', `/api/v1/tenants/${tenantId}/statement.pdf`, adminToken);
    expect(res.status).toBe(200);

    const statement = captured.statement as Json;
    expect(statement).toBeTruthy();
    const totals = statement.totals as Json;
    // The passthrough: draftInvoices must reach the PDF component.
    expect(totals.draftInvoices).toBe(1);
    expect(totals.invoiced).toBe(9000);
    expect(totals.outstanding).toBe(9000);
  });

  it('tenant statement carries draftInvoices 0 (drafts already filtered)', async () => {
    const { tenantId, tenantToken } = await seedTenantWithInvoices();

    const res = await req('GET', `/api/v1/tenants/${tenantId}/statement.pdf`, tenantToken);
    expect(res.status).toBe(200);

    const totals = (captured.statement as Json).totals as Json;
    expect(totals.draftInvoices).toBe(0);
    expect(totals.invoiced).toBe(9000);
  });
});
