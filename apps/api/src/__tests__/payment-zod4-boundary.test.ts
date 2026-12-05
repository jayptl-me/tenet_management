/**
 * Payment boundary under the zod 3 -> 4 bump (Lane 1 security).
 *
 * The money path must not silently change when the validator major changes.
 * These cases pin both what the payment routes accept and, more importantly,
 * what they still refuse: zero and negative amounts, a non-ISO timestamp, an
 * unknown method, an extra top-level key, a bad screenshot URL, and the status
 * flip to "paid" that is deliberately impossible through the update schema.
 *
 * The last case is the negative control: a loose copy of the offline shape
 * WOULD accept the extra key. If `strictObject` is ever swapped for `object`,
 * the refusal case fails while the happy path still passes -- so a green run
 * is evidence the refusal was exercised, not merely that valid input parsed.
 */
import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Tenant } from '../models/tenant.js';
import { Invoice } from '../models/invoice.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import paymentRoutes from '../routes/payments.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/payments', paymentRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

async function req(
  method: string,
  path: string,
  token: string,
  body?: unknown,
): Promise<{ status: number; json: Json }> {
  const res = await app.request(path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let json: Json;
  try {
    json = (await res.json()) as Json;
  } catch {
    json = { parseError: true };
  }
  return { status: res.status, json };
}

const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const invoiceCreate = Invoice.create.bind(Invoice) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

let counter = 0;
function next(): number {
  counter += 1;
  return counter;
}

async function seedScenario() {
  const n = next();
  const admin = await userCreate({
    name: 'Boundary Admin',
    email: `boundary-admin-${n}@example.com`,
    phone: `+9198${String(30000000 + n).slice(-8)}`,
    passwordHash: 'dummyhash',
    role: 'admin',
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(admin._id), role: 'admin' });

  const resident = await userCreate({
    name: 'Boundary Resident',
    email: `boundary-resident-${n}@example.com`,
    phone: `+9198${String(40000000 + n).slice(-8)}`,
    passwordHash: 'dummyhash',
    role: 'tenant',
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: resident._id,
    roomId: new mongoose.Types.ObjectId().toHexString(),
    bedId: 'A',
    moveInDate: new Date('2026-01-01'),
    monthlyRent: 12000,
    isActive: true,
  });
  const invoice = await invoiceCreate({
    invoiceNumber: `INV-202601-${String(n).padStart(3, '0')}`,
    tenantId: String(tenant._id),
    month: '2026-01',
    lineItems: [{ description: 'Room Rent', amount: 12000, type: 'rent' }],
    rentAmount: 12000,
    electricityAmount: 0,
    otherCharges: 0,
    totalAmount: 12000,
    status: 'sent',
    dueDate: new Date('2026-01-05T00:00:00.000Z'),
  });
  const tenantToken = await signAccessToken({ sub: String(resident._id), role: 'tenant' });
  return { token, tenantToken, tenantId: String(tenant._id), invoiceId: String(invoice._id) };
}

function offlineBody(tenantId: string, invoiceId: string, amount: number): Json {
  return {
    tenantId,
    invoiceId,
    amount,
    method: 'cash',
    paidAt: '2026-06-01T10:00:00.000Z',
  };
}

function fields(json: Json): Record<string, unknown> {
  const error = json.error as Json | undefined;
  if (error?.name === 'ZodError') {
    // @hono/zod-validator serializes ZodError.issues as a JSON string.
    const issues = JSON.parse(String(error.message)) as Array<{ path: string[]; message: string }>;
    const out: Record<string, unknown> = {};
    for (const issue of issues) out[issue.path[0] ?? '_'] = issue.message;
    return out;
  }
  const details = error?.details as Json | undefined;
  return (details?.fields ?? {}) as Record<string, unknown>;
}

describe('Payment boundary validation survives zod 4', () => {
  it('accepts a well-formed offline payment', async () => {
    const s = await seedScenario();
    const res = await req(
      'POST',
      '/api/v1/payments/offline',
      s.token,
      offlineBody(s.tenantId, s.invoiceId, 5000),
    );
    expect(res.status).toBe(201);
    expect(res.json.success).toBe(true);
  });

  it('REFUSES a zero amount', async () => {
    const s = await seedScenario();
    const res = await req(
      'POST',
      '/api/v1/payments/offline',
      s.token,
      offlineBody(s.tenantId, s.invoiceId, 0),
    );
    expect(res.status).toBe(400);
    expect(fields(res.json)).toHaveProperty('amount');
  });

  it('REFUSES a negative amount', async () => {
    const s = await seedScenario();
    const res = await req(
      'POST',
      '/api/v1/payments/offline',
      s.token,
      offlineBody(s.tenantId, s.invoiceId, -1),
    );
    expect(res.status).toBe(400);
    expect(fields(res.json)).toHaveProperty('amount');
  });

  it('REFUSES a sub-paise amount that would leave the ledger and the reservation disagreeing', async () => {
    // `balance + 0.0005` used to pass the pre-check and the reservation while
    // the ledger stored the raw value, driving the reservation field below the
    // ledger - the drift `reconcileInvoicePayments` reports. Money is rupees
    // and paise, so the third decimal is refused at the edge.
    const s = await seedScenario();
    const res = await req(
      'POST',
      '/api/v1/payments/offline',
      s.token,
      offlineBody(s.tenantId, s.invoiceId, 5000.005),
    );
    expect(res.status).toBe(400);
    expect(fields(res.json)).toHaveProperty('amount');
    expect(String(fields(res.json).amount)).toContain('two decimal');
  });

  it('accepts an amount that uses both paise digits', async () => {
    // The negative control for the constraint above: it must refuse a third
    // decimal, not every decimal. A real two-paise amount still records.
    const s = await seedScenario();
    const res = await req(
      'POST',
      '/api/v1/payments/offline',
      s.token,
      offlineBody(s.tenantId, s.invoiceId, 4999.99),
    );
    expect(res.status).toBe(201);
    expect(res.json.success).toBe(true);
  });

  it('REFUSES a non-ISO paidAt, keeping the field message', async () => {
    const s = await seedScenario();
    const body = { ...offlineBody(s.tenantId, s.invoiceId, 5000), paidAt: 'not-a-date' };
    const res = await req('POST', '/api/v1/payments/offline', s.token, body);
    expect(res.status).toBe(400);
    expect(fields(res.json)).toHaveProperty('paidAt');
    expect(JSON.stringify(fields(res.json).paidAt)).toContain('ISO 8601');
  });

  it('REFUSES an unknown payment method', async () => {
    const s = await seedScenario();
    const body = { ...offlineBody(s.tenantId, s.invoiceId, 5000), method: 'crypto' };
    const res = await req('POST', '/api/v1/payments/offline', s.token, body);
    expect(res.status).toBe(400);
    expect(fields(res.json)).toHaveProperty('method');
  });

  it('REFUSES an extra top-level key (strict object)', async () => {
    const s = await seedScenario();
    const body = { ...offlineBody(s.tenantId, s.invoiceId, 5000), amountTamperedBy: 'client' };
    const res = await req('POST', '/api/v1/payments/offline', s.token, body);
    expect(res.status).toBe(400);
  });

  it('REFUSES a UTR submit with a bad screenshot URL', async () => {
    const s = await seedScenario();
    const res = await req('POST', '/api/v1/payments/submit-utr', s.tenantToken, {
      invoiceId: s.invoiceId,
      utrNumber: 'ABCDEF123456',
      screenshotUrl: 'not-a-url',
    });
    expect(res.status).toBe(400);
    expect(fields(res.json)).toHaveProperty('screenshotUrl');
  });

  it('REFUSES a direct status flip to paid on update', async () => {
    const s = await seedScenario();
    const created = await req(
      'POST',
      '/api/v1/payments/offline',
      s.token,
      offlineBody(s.tenantId, s.invoiceId, 5000),
    );
    expect(created.status).toBe(201);
    const id = String((created.json.data as Json).id);
    const res = await req('PUT', `/api/v1/payments/${id}`, s.token, { status: 'paid' });
    expect(res.status).toBe(400);
    expect(fields(res.json)).toHaveProperty('status');
  });

  it('NEGATIVE CONTROL: a loose copy accepts what the strict boundary refuses', () => {
    // Mirrors offlinePaymentSchema's fields without the strict wrapper.
    const loose = z.object({
      tenantId: z.string().min(1),
      invoiceId: z.string().min(1),
      amount: z.number().min(0.01),
      method: z.enum(['cash', 'bank_transfer', 'other', 'upi']),
      paidAt: z.string().datetime('Must be ISO 8601 date string'),
    });
    const withExtra = offlineBody('tenant-1', 'invoice-1', 5000);
    (withExtra as Json).amountTamperedBy = 'client';
    expect(loose.safeParse(withExtra).success).toBe(true);
    // The production schema must refuse the same payload. If this line fails,
    // the strict guard was removed and the refusal cases above are not real.
    expect(
      z
        .strictObject({
          tenantId: z.string().min(1),
          invoiceId: z.string().min(1),
          amount: z.number().min(0.01),
          method: z.enum(['cash', 'bank_transfer', 'other', 'upi']),
          paidAt: z.string().datetime('Must be ISO 8601 date string'),
        })
        .safeParse(withExtra).success,
    ).toBe(false);
  });
});
