import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { authGuard } from '../middleware/auth.js';
import { adminOnly, tenantOnly } from '../middleware/roles.js';
import { badRequest, parseId, parsePagination } from '../lib/routeUtils.js';
import {
  deleteInvoice,
  generateBulkInvoicesWithAudit,
  generateInvoicePdfBuffer,
  generateSingleInvoiceWithAudit,
  getInvoiceAging,
  getInvoiceDetails,
  getInvoicePaymentStatus,
  getInvoiceStatusCounts,
  getMyInvoices,
  listInvoices,
  previewBulkInvoices,
  updateInvoice,
} from '../services/invoice.service.js';
import { createPdfResponse } from '../services/pdf.service.js';

const invoices = new Hono();

// ── Schemas ─────────────────────────────────────────────
const generateBulkSchema = z.strictObject({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM format'),
});

const generateSingleSchema = z.strictObject({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM format'),
  lineItems: z
    .array(
      z.strictObject({
        description: z.string().min(1, 'Description is required'),
        amount: z.number().min(0, 'Amount cannot be negative'),
      }),
    )
    .optional(),
  dueDate: z.string().optional(),
});

const updateInvoiceSchema = z.strictObject({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM format')
    .optional(),
  tenantId: z.string().min(1).optional(),
  rentAmount: z.number().min(0).optional(),
  electricityAmount: z.number().min(0).optional(),
  otherCharges: z.number().min(0).optional(),
  lineItems: z
    .array(
      z.strictObject({
        description: z.string().min(1),
        amount: z.number().min(0),
      }),
    )
    .optional(),
  status: z.enum(['draft', 'sent', 'overdue', 'cancelled']).optional(),
  dueDate: z.string().optional(),
});

// ── GET /invoices ───────────────────────────────────────
invoices.get('/', authGuard, adminOnly, async (c) => {
  const pagination = parsePagination(c);
  const result = await listInvoices({
    ...pagination,
    month: c.req.query('month'),
    status: c.req.query('status'),
    tenantId: c.req.query('tenantId'),
    search: c.req.query('search')?.trim(),
  });
  return c.json({ success: true, data: result.data, meta: result.meta });
});

// ── GET /invoices/status-counts ─────────────────────────
invoices.get('/status-counts', authGuard, adminOnly, async (c) => {
  const counts = await getInvoiceStatusCounts(c.req.query('month'));
  return c.json({ success: true, data: counts });
});

// ── GET /invoices/preview-bulk ──────────────────────────
invoices.get('/preview-bulk', authGuard, adminOnly, async (c) => {
  const month = c.req.query('month') ?? '';
  const data = await previewBulkInvoices(month);
  return c.json({ success: true, data });
});

// ── GET /invoices/my ────────────────────────────────────
invoices.get('/my', authGuard, tenantOnly, async (c) => {
  const data = await getMyInvoices(c.get('user').sub);
  return c.json({ success: true, data });
});

// ── POST /invoices/generate-bulk ────────────────────────
invoices.post(
  '/generate-bulk',
  authGuard,
  adminOnly,
  zValidator('json', generateBulkSchema),
  async (c) => {
    const { month } = c.req.valid('json');
    const data = await generateBulkInvoicesWithAudit(month, c.get('user').sub);
    return c.json({ success: true, data });
  },
);

// ── GET /invoices/aging -- AR aging buckets (admin) ──────
invoices.get('/aging', authGuard, adminOnly, async (c) => {
  const data = await getInvoiceAging();
  return c.json({ success: true, data });
});

// ── POST /invoices/generate-single ──────────────────────
invoices.post(
  '/generate-single',
  authGuard,
  adminOnly,
  zValidator('json', generateSingleSchema),
  async (c) => {
    const body = c.req.valid('json');
    const invoice = await generateSingleInvoiceWithAudit(body, c.get('user').sub);
    return c.json({ success: true, data: invoice }, 201);
  },
);

// ── GET /invoices/:id ───────────────────────────────────
invoices.get('/:id', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid invoice ID');
  const data = await getInvoiceDetails(id, c.get('user'));
  return c.json({ success: true, data });
});

// ── PUT /invoices/:id -- update amounts / status (admin) ─
invoices.put('/:id', authGuard, adminOnly, zValidator('json', updateInvoiceSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid invoice ID');
  const populated = await updateInvoice(id, c.req.valid('json'), c.get('user').sub);
  return c.json({ success: true, data: populated });
});

// ── GET /invoices/:id/pdf ───────────────────────────────
invoices.get('/:id/pdf', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid invoice ID');
  const { pdfBuffer, fileName } = await generateInvoicePdfBuffer(id, c.get('user'));
  return createPdfResponse(pdfBuffer, fileName);
});

// ── DELETE /invoices/:id ──────────────────────────────────
invoices.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid invoice ID');
  const data = await deleteInvoice(id, c.get('user').sub);
  return c.json({ success: true, data });
});

// ── GET /invoices/:id/payment-status ────────────────────
invoices.get('/:id/payment-status', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid invoice ID');
  const data = await getInvoicePaymentStatus(id, c.get('user'));
  return c.json({ success: true, data });
});

export default invoices;
