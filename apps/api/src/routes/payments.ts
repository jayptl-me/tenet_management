import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { authGuard } from '../middleware/auth.js';
import { adminOnly, tenantOnly } from '../middleware/roles.js';
import { badRequest, parseId, parsePagination } from '../lib/routeUtils.js';
import {
  deletePayment,
  generateInvoiceQrCode,
  getMyPayments,
  getPaymentById,
  getPaymentReceipt,
  getPaymentsMonthSummary,
  getPaymentStatusCounts,
  getPaymentTrend,
  listPayments,
  listPendingVerificationPayments,
  recordOfflinePayment,
  submitUtrPayment,
  updatePayment,
  verifyPayment,
  verifyUtrPayment,
  voidPayment,
} from '../services/payment.service.js';

export { getPaymentsMonthSummary };

const payments = new Hono();

// ── Schemas ─────────────────────────────────────────────

const offlinePaymentSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  invoiceId: z.string().min(1, 'Invoice ID is required'),
  amount: z.number().min(0.01, 'Amount must be greater than 0'),
  method: z.enum(['cash', 'bank_transfer', 'other', 'upi']),
  type: z.enum(['rent', 'electricity', 'deposit', 'laundry', 'other']).optional(),
  paidAt: z.string().datetime('Must be ISO 8601 date string'),
  notes: z.string().max(500).optional(),
});

const utrSubmitSchema = z.strictObject({
  invoiceId: z.string().min(1, 'Invoice ID is required'),
  utrNumber: z
    .string()
    .min(6, 'UTR must be at least 6 characters')
    .max(22, 'UTR cannot exceed 22 characters')
    .toUpperCase()
    .trim(),
  screenshotUrl: z.string().url().optional(),
});

const verifyUtrSchema = z.strictObject({
  status: z.enum(['paid', 'rejected']),
  notes: z.string().max(500).optional(),
});

const updatePaymentSchema = z.strictObject({
  amount: z.number().min(0.01, 'Amount must be greater than 0').optional(),
  method: z.enum(['upi', 'cash', 'bank_transfer', 'other']).optional(),
  type: z.enum(['rent', 'electricity', 'deposit', 'laundry', 'other']).optional(),
  status: z.enum(['pending', 'pending_verification', 'overdue', 'cancelled']).optional(),
  notes: z.string().max(500).optional(),
});

const verifyPaymentSchema = z.strictObject({
  approved: z.boolean(),
  notes: z.string().max(500).optional(),
});

// ── GET /payments ───────────────────────────────────────
payments.get('/', authGuard, adminOnly, async (c) => {
  const pagination = parsePagination(c);
  const result = await listPayments({
    ...pagination,
    status: c.req.query('status'),
    month: c.req.query('month'),
    tenantId: c.req.query('tenantId'),
    roomId: c.req.query('roomId'),
    method: c.req.query('method'),
    type: c.req.query('type'),
    search: c.req.query('search')?.trim(),
    fromDate: c.req.query('fromDate'),
    toDate: c.req.query('toDate'),
  });
  return c.json({ success: true, data: result.data, meta: result.meta });
});

// ── GET /payments/status-counts ─────────────────────────
payments.get('/status-counts', authGuard, adminOnly, async (c) => {
  const counts = await getPaymentStatusCounts(c.req.query('month'));
  return c.json({ success: true, data: counts });
});

// ── GET /payments/summary ───────────────────────────────
payments.get('/summary', authGuard, adminOnly, async (c) => {
  const monthParam = c.req.query('month');
  let currentMonth: string;
  if (monthParam) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
      return badRequest(c, 'month must be YYYY-MM format', 'INVALID_MONTH');
    }
    currentMonth = monthParam;
  } else {
    const now = new Date();
    currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  const data = await getPaymentsMonthSummary(currentMonth);
  return c.json({ success: true, data });
});

// ── GET /payments/trend?months=6 ────────────────────────
payments.get('/trend', authGuard, adminOnly, async (c) => {
  const monthsParam = Number(c.req.query('months')) || 6;
  const data = await getPaymentTrend(monthsParam);
  return c.json({ success: true, data });
});

// ── GET /payments/my ────────────────────────────────────
payments.get('/my', authGuard, tenantOnly, async (c) => {
  const data = await getMyPayments(c.get('user').sub);
  return c.json({ success: true, data });
});

// ── POST /payments/offline ──────────────────────────────
payments.post(
  '/offline',
  authGuard,
  adminOnly,
  zValidator('json', offlinePaymentSchema),
  async (c) => {
    const data = await recordOfflinePayment(c.req.valid('json'), c.get('user').sub);
    return c.json({ success: true, data }, 201);
  },
);

// ── GET /payments/qr-code ───────────────────────────────
payments.get('/qr-code', authGuard, async (c) => {
  const invoiceId = c.req.query('invoiceId');
  if (!invoiceId) return badRequest(c, 'invoiceId query param required');
  const data = await generateInvoiceQrCode(invoiceId, c.get('user'));
  return c.json({ success: true, data });
});

// ── POST /payments/submit-utr ───────────────────────────
payments.post(
  '/submit-utr',
  authGuard,
  tenantOnly,
  zValidator('json', utrSubmitSchema),
  async (c) => {
    const result = await submitUtrPayment(c.req.valid('json'), c.get('user').sub);
    return c.json({ success: true, data: result.data }, result.created ? 201 : 200);
  },
);

// ── POST /payments/verify-utr/:paymentId ────────────────
payments.post(
  '/verify-utr/:paymentId',
  authGuard,
  adminOnly,
  zValidator('json', verifyUtrSchema),
  async (c) => {
    const paymentId = parseId(c.req.param('paymentId'));
    if (!paymentId) return badRequest(c, 'Invalid payment ID');
    const data = await verifyUtrPayment(paymentId, c.req.valid('json'), c.get('user').sub);
    return c.json({ success: true, data });
  },
);

// ── GET /payments/pending-verification ──────────────────
payments.get('/pending-verification', authGuard, adminOnly, async (c) => {
  const pagination = parsePagination(c);
  const result = await listPendingVerificationPayments(pagination);
  return c.json({ success: true, data: result.data, meta: result.meta });
});

// ── GET /payments/:id/receipt ───────────────────────────
payments.get('/:id/receipt', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid payment ID');
  const data = await getPaymentReceipt(id, c.get('user'));
  return c.json({ success: true, data });
});

// ── GET /payments/:id ───────────────────────────────────
payments.get('/:id', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid payment ID');
  const data = await getPaymentById(id, c.get('user'));
  return c.json({ success: true, data });
});

// ── PUT /payments/:id ───────────────────────────────────
payments.put('/:id', authGuard, adminOnly, zValidator('json', updatePaymentSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid payment ID');
  const data = await updatePayment(id, c.req.valid('json'), c.get('user').sub);
  return c.json({ success: true, data });
});

// ── POST /payments/:id/verify ───────────────────────────
payments.post(
  '/:id/verify',
  authGuard,
  adminOnly,
  zValidator('json', verifyPaymentSchema),
  async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid payment ID');
    const data = await verifyPayment(id, c.req.valid('json'), c.get('user').sub);
    return c.json({ success: true, data });
  },
);

// ── POST /payments/:id/void ─────────────────────────────
payments.post(
  '/:id/void',
  authGuard,
  adminOnly,
  zValidator('json', z.strictObject({ notes: z.string().max(500).optional() })),
  async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid payment ID');
    const data = await voidPayment(id, c.req.valid('json').notes, c.get('user').sub);
    return c.json({ success: true, data });
  },
);

// ── DELETE /payments/:id ────────────────────────────────
payments.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid payment ID');
  const data = await deletePayment(id, c.get('user').sub);
  return c.json({ success: true, data });
});

export default payments;
