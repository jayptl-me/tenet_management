import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { badRequest, parseId, parsePagination } from '../lib/routeUtils.js';
import {
  createElectricityBill,
  deleteElectricityBill,
  distributeElectricityBill,
  finalizeElectricityBill,
  getElectricityBillById,
  getMyElectricityReadings,
  getTenantElectricityShare,
  listElectricityBills,
  removeElectricityBillImage,
  updateElectricityBill,
  uploadElectricityBillFile,
} from '../services/electricity.service.js';

const electricity = new Hono();

// ── Schemas ─────────────────────────────────────────────

const roomReadingSchema = z.strictObject({
  roomId: z.string().min(1, 'Room ID is required'),
  previousReading: z.number().min(0, 'Previous reading cannot be negative'),
  currentReading: z.number().min(0, 'Current reading cannot be negative'),
  ratePerUnit: z.number().min(0, 'Rate per unit cannot be negative'),
});

const createBillSchema = z.strictObject({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be YYYY-MM format'),
  totalBillAmount: z.number().min(0, 'Total bill amount cannot be negative'),
  billImageUrl: z.string().url().optional(),
  varianceReason: z.string().trim().max(500).optional(),
  roomEntries: z.array(roomReadingSchema).min(1, 'At least one room entry is required'),
  notes: z.string().max(500).optional(),
});

const updateBillSchema = createBillSchema.partial();

// ── GET /electricity ────────────────────────────────────
electricity.get('/', authGuard, adminOnly, async (c) => {
  const pagination = parsePagination(c);
  const result = await listElectricityBills({
    ...pagination,
    month: c.req.query('month'),
    status: c.req.query('status'),
  });
  return c.json({ success: true, data: result.data, meta: result.meta });
});

// ── GET /electricity/my ─────────────────────────────────
electricity.get('/my', authGuard, async (c) => {
  const data = await getMyElectricityReadings(c.get('user'), c.req.query('month'));
  return c.json({ success: true, data });
});

// ── GET /electricity/share ──────────────────────────────
electricity.get('/share', authGuard, adminOnly, async (c) => {
  const tenantId = c.req.query('tenantId') ?? '';
  const month = c.req.query('month') ?? '';
  const data = await getTenantElectricityShare(tenantId, month);
  return c.json({ success: true, data });
});

// ── GET /electricity/:id ────────────────────────────────
electricity.get('/:id', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');
  const data = await getElectricityBillById(id, c.get('user'));
  return c.json({ success: true, data });
});

// ── POST /electricity ───────────────────────────────────
electricity.post('/', authGuard, adminOnly, zValidator('json', createBillSchema), async (c) => {
  const populated = await createElectricityBill(c.req.valid('json'), c.get('user').sub);
  return c.json({ success: true, data: populated }, 201);
});

// ── PUT /electricity/:id ────────────────────────────────
electricity.put('/:id', authGuard, adminOnly, zValidator('json', updateBillSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');
  const populated = await updateElectricityBill(id, c.req.valid('json'), c.get('user').sub);
  return c.json({ success: true, data: populated });
});

// ── POST /electricity/:id/finalize ──────────────────────
electricity.post('/:id/finalize', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');
  const data = await finalizeElectricityBill(id, c.get('user').sub);
  return c.json({ success: true, data });
});

// ── POST /electricity/:id/distribute ────────────────────
electricity.post('/:id/distribute', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');
  const data = await distributeElectricityBill(id, c.get('user').sub);
  return c.json({ success: true, data });
});

// ── POST /electricity/:id/image ─────────────────────────
electricity.post('/:id/image', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');
  const body = await c.req.parseBody();
  const file = body?.file as File | undefined;
  const data = await uploadElectricityBillFile(id, file, c.get('user').sub);
  return c.json({ success: true, data });
});

// ── DELETE /electricity/:id/image ───────────────────────
electricity.delete('/:id/image', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');
  const data = await removeElectricityBillImage(id, c.get('user').sub);
  return c.json({ success: true, data });
});

// ── DELETE /electricity/:id ─────────────────────────────
electricity.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid bill ID');
  const data = await deleteElectricityBill(id, c.get('user').sub);
  return c.json({ success: true, data });
});

export default electricity;
