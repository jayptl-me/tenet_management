import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { parsePagination, parseId, badRequest } from '../lib/routeUtils.js';
import { ValidationError } from '../lib/errors.js';
import { createPdfResponse } from '../services/pdf.service.js';
import {
  checkoutTenant,
  createTenant,
  deleteTenantCascade,
  generatePoliceVerificationPdfBuffer,
  generateTenantStatementPdfBuffer,
  getTenantActivity,
  getTenantById,
  getTenantComplaints,
  getTenantDocumentAccess,
  getTenantDues,
  getTenantInvoices,
  getTenantPayments,
  listTenants,
  reinstateTenant,
  updateSelfProfile,
  updateTenant,
  uploadAdminKycDocument,
  uploadSelfKycDocument,
  verifyTenantKyc,
} from '../services/tenant.service.js';

// ── Zod Schemas ──────────────────────────────────────────

const emergencyContactSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  phone: z
    .string()
    .trim()
    .regex(/^\+91[6-9]\d{9}$/, 'Must be +91 format Indian mobile number'),
  relation: z.string().trim().min(1).max(50),
});

const addressSchema = z.strictObject({
  street: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  district: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Must be a 6-digit Indian PIN code')
    .optional()
    .or(z.literal('')),
  policeStation: z.string().trim().max(100).optional(),
});

const localReferenceSchema = z.strictObject({
  name: z.string().trim().max(100).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+91[6-9]\d{9}$/, 'Must be +91XXXXXXXXXX format')
    .optional()
    .or(z.literal('')),
  relation: z.string().trim().max(50).optional(),
  address: z.string().trim().max(250).optional(),
});

const verificationProfileSchema = z.strictObject({
  fatherOrSpouseName: z.string().trim().max(100).optional(),
  dob: z.string().optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  bloodGroup: z.string().trim().max(10).optional(),
  identificationMark: z.string().trim().max(200).optional(),
  permanentAddress: addressSchema.optional(),
  occupation: z
    .strictObject({
      category: z.enum(['salaried', 'student', 'business', 'other']).optional(),
      organizationName: z.string().trim().max(150).optional(),
      officeAddress: z.string().trim().max(250).optional(),
      idNumber: z.string().trim().max(100).optional(),
      contactPhone: z.string().trim().max(20).optional(),
    })
    .optional(),
  localReferences: z.array(localReferenceSchema).max(2).optional(),
  stayPurpose: z.string().trim().max(200).optional(),
});

const createTenantSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  email: z.string().email().max(255).toLowerCase().trim(),
  phone: z
    .string()
    .trim()
    .regex(/^\+91[6-9]\d{9}$/, 'Must be +91XXXXXXXXXX format'),
  roomId: z.string().min(1, 'Room ID is required'),
  bedId: z.string().min(1, 'Bed ID is required'),
  moveInDate: z.string().datetime('Must be ISO 8601 date string'),
  monthlyRent: z.number().min(1000).max(50000),
  depositPaid: z.number().min(0).optional(),
  emergencyContact: emergencyContactSchema.optional(),
  aadhaarUrl: z.string().url().optional(),
  photoUrl: z.string().url().optional(),
  enquiryId: z.string().optional(),
  verificationProfile: verificationProfileSchema.optional(),
});

const updateTenantSchema = z.strictObject({
  monthlyRent: z.number().min(1000).max(50000).optional(),
  depositPaid: z.number().min(0).optional(),
  bedId: z.enum(['A', 'B', 'C', 'D']).optional(),
  roomId: z.string().min(1).optional(),
  moveInDate: z.string().optional(),
  emergencyContact: emergencyContactSchema.optional(),
  verificationProfile: verificationProfileSchema.optional(),
  user: z
    .strictObject({
      name: z.string().trim().min(2).max(100).optional(),
      email: z.string().email().max(255).toLowerCase().trim().optional(),
      phone: z
        .string()
        .trim()
        .regex(/^\+91[6-9]\d{9}$/, 'Must be +91XXXXXXXXXX format')
        .optional(),
    })
    .optional(),
});

const reinstateSchema = z
  .object({
    roomId: z.string().min(1).optional(),
    bedId: z.enum(['A', 'B', 'C', 'D']).optional(),
  })
  .optional()
  .default({});

const selfProfileSchema = z.strictObject({
  phone: z
    .string()
    .trim()
    .regex(/^\+91[6-9]\d{9}$/, 'Must be +91XXXXXXXXXX format')
    .optional(),
  emergencyContact: emergencyContactSchema.optional(),
});

// ── Router ───────────────────────────────────────────────

const router = new Hono();

// ── POST / -- create tenant with full transaction (admin only)
router.post('/', authGuard, adminOnly, zValidator('json', createTenantSchema), async (c) => {
  const adminId = (c.get('user') as { sub?: string } | undefined)?.sub ?? 'system';
  const data = await createTenant(c.req.valid('json'), adminId);
  return c.json({ success: true, data }, 201);
});

// ── GET / -- paginated list with filters (admin only)
router.get('/', authGuard, adminOnly, async (c) => {
  const { page, limit } = parsePagination(c);
  const result = await listTenants({
    page,
    limit,
    isActive: c.req.query('isActive'),
    roomId: c.req.query('roomId'),
    floorId: c.req.query('floorId'),
    search: c.req.query('search'),
    sortParam: c.req.query('sort'),
  });
  return c.json({ success: true, data: result.data, meta: result.meta });
});

// ── POST /me/documents -- tenant self-service KYC upload
router.post('/me/documents', authGuard, async (c) => {
  const body = await c.req.parseBody();
  const data = await uploadSelfKycDocument(c.get('user'), {
    docType: typeof body?.docType === 'string' ? body.docType : undefined,
    file: body?.file as File | undefined,
    idNumberMasked:
      typeof body?.idNumberMasked === 'string' && body.idNumberMasked.trim()
        ? body.idNumberMasked.trim()
        : undefined,
    consentGiven: body?.consentGiven === 'true',
    ip: c.req.header('x-forwarded-for') || undefined,
    userAgent: c.req.header('user-agent') || undefined,
  });
  return c.json({ success: true, data });
});

// ── PATCH /me/profile -- tenant self-service profile update
router.patch('/me/profile', authGuard, zValidator('json', selfProfileSchema), async (c) => {
  const data = await updateSelfProfile(c.get('user'), c.req.valid('json'));
  return c.json({ success: true, data });
});

// ── GET /:id -- single tenant (admin or self)
router.get('/:id', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const data = await getTenantById(id, c.get('user'));
  return c.json({ success: true, data });
});

// ── PUT /:id -- update (admin only) -- atomic room/bed transfer
router.put('/:id', authGuard, adminOnly, zValidator('json', updateTenantSchema), async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const data = await updateTenant(id, c.req.valid('json'), c.get('user').sub);
  return c.json({ success: true, data });
});

// ── POST /:id/checkout -- checkout tenant (admin only)
router.post('/:id/checkout', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const data = await checkoutTenant(id, c.get('user').sub);
  return c.json({ success: true, data });
});

// ── POST /:id/reinstate -- reinstate a checked-out tenant (admin only)
router.post(
  '/:id/reinstate',
  authGuard,
  adminOnly,
  zValidator('json', reinstateSchema),
  async (c) => {
    const id = parseId(c.req.param('id'));
    if (!id) return badRequest(c, 'Invalid tenant ID');
    const adminId = (c.get('user') as { sub?: string } | undefined)?.sub ?? 'system';
    const data = await reinstateTenant(id, c.req.valid('json'), adminId);
    return c.json({ success: true, data });
  },
);

// ── POST /:id/documents -- upload KYC documents (admin only)
router.post('/:id/documents', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) throw new ValidationError('Invalid tenant ID');
  const body = await c.req.parseBody();
  const adminId = (c.get('user') as { sub?: string }).sub ?? 'system';
  const data = await uploadAdminKycDocument(id, adminId, {
    docType: typeof body?.docType === 'string' ? body.docType : undefined,
    file: body?.file as File | undefined,
    idNumberMasked:
      typeof body?.idNumberMasked === 'string' && body.idNumberMasked.trim()
        ? body.idNumberMasked.trim()
        : undefined,
    consentGiven: body?.consentGiven === 'true',
    ip: c.req.header('x-forwarded-for') || undefined,
    userAgent: c.req.header('user-agent') || undefined,
  });
  return c.json({ success: true, data });
});

// ── POST /:id/verify-kyc -- admin marks tenant KYC documents as verified
router.post('/:id/verify-kyc', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const adminId = (c.get('user') as { sub?: string } | undefined)?.sub ?? 'system';
  const data = await verifyTenantKyc(id, adminId, {
    ip: c.req.header('x-forwarded-for') || undefined,
    userAgent: c.req.header('user-agent') || undefined,
  });
  return c.json({ success: true, data });
});

// ── GET /:id/documents/:docType -- retrieve signed URL for KYC document
router.get('/:id/documents/:docType', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const data = await getTenantDocumentAccess(id, c.req.param('docType'), c.get('user'));
  if (c.req.query('redirect') === 'true') {
    return c.redirect(data.url);
  }
  return c.json({ success: true, data });
});

// ── GET /:id/police-verification.pdf -- police verification form PDF
router.get('/:id/police-verification.pdf', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const { pdfBuffer, fileName } = await generatePoliceVerificationPdfBuffer(id, c.get('user'));
  return createPdfResponse(pdfBuffer, fileName);
});

// ── GET /:id/payments
router.get('/:id/payments', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const data = await getTenantPayments(id, c.get('user'));
  return c.json({ success: true, data });
});

// ── GET /:id/complaints
router.get('/:id/complaints', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const data = await getTenantComplaints(id, c.get('user'));
  return c.json({ success: true, data });
});

// ── DELETE /:id -- delete tenant with full cascade (admin only)
router.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const adminId = (c.get('user') as { sub?: string } | undefined)?.sub ?? 'system';
  const data = await deleteTenantCascade(id, adminId);
  return c.json({ success: true, data });
});

// ── GET /:id/invoices
router.get('/:id/invoices', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const data = await getTenantInvoices(id, c.get('user'));
  return c.json({ success: true, data });
});

// ── GET /:id/dues -- checkout dues summary (admin only)
router.get('/:id/dues', authGuard, adminOnly, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const data = await getTenantDues(id);
  return c.json({ success: true, data });
});

// ── GET /:id/statement.pdf -- Statement of Account PDF
router.get('/:id/statement.pdf', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const { pdfBuffer, fileName } = await generateTenantStatementPdfBuffer(id, c.get('user'));
  return createPdfResponse(pdfBuffer, fileName);
});

// ── GET /:id/activity -- aggregated tenant activity timeline
router.get('/:id/activity', authGuard, async (c) => {
  const id = parseId(c.req.param('id'));
  if (!id) return badRequest(c, 'Invalid tenant ID');
  const data = await getTenantActivity(id, c.get('user'));
  return c.json({ success: true, data });
});

export default router;
