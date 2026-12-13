/**
 * Streaming CSV export route tests for GET /api/v1/exports/:resource.
 * Validates:
 * 1. Auth & RBAC (401 unauthenticated, 403 tenant/guardian, 200 admin).
 * 2. Unsupported resource & invalid profile rejection (400).
 * 3. Exporting >100 matching records (audit-logs and complaints) in one HTTP request
 *    without silent 100-row truncation.
 * 4. Filter parity (status, category, priority, action, resource, search, date range).
 * 5. RFC-4180 + CWE-1236 formula-injection neutralization and sensitive-field stripping.
 * 6. Row-cap enforcement with X-Export-Row-Count, X-Export-Truncated, and X-Export-Limit headers.
 * 7. Clean MongoDB cursor closure when the client aborts mid-stream.
 * 8. Server-side audit log recording with actual streamed row count and resource name.
 */
import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { createExportsRouter } from '../routes/exports.js';
import { signAccessToken } from '../lib/jwt.js';
import { EXPORT_RESOURCES, type ExportResource } from '@pg/types';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Payment } from '../models/payment.js';
import { Invoice } from '../models/invoice.js';
import { Complaint } from '../models/complaint.js';
import { Enquiry } from '../models/enquiry.js';
import { Visitor } from '../models/visitor.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { ElectricityBill } from '../models/electricityBill.js';
import { Asset } from '../models/asset.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { Guardian } from '../models/guardian.js';
import { NoticePost } from '../models/noticePost.js';
import { DailyMenu } from '../models/dailyMenu.js';
import { LaundrySlot } from '../models/laundrySlot.js';
import { WashingMachine } from '../models/washingMachine.js';
import { AuditLog } from '../models/auditLog.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { Notification } from '../models/notification.js';

type AnyDoc = Record<string, unknown>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

function buildApp(options?: Parameters<typeof createExportsRouter>[0]) {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/exports', createExportsRouter(options));
  app.route('/', api);
  return app;
}

async function createAuthUser(role: 'admin' | 'tenant' | 'guardian', name?: string) {
  const unique = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const user = await userCreate({
    name: name ?? `Test ${role}`,
    email: `${role}-${unique}@test.com`,
    phone: `+9198${String(Math.floor(10000000 + Math.random() * 89999999))}`,
    passwordHash: '$2a$10$supersecrethashvalue123456789012345678901234567890',
    ntfyTopic: `secret-ntfy-topic-${unique}`,
    role,
    isActive: true,
  });
  const token = await signAccessToken({ sub: String(user._id), role });
  return { user, token };
}

async function createResidentFixture(name = 'Aarav Sharma') {
  const { user } = await createAuthUser('tenant', name);
  const floor = await floorCreate({ floorNumber: 1, label: 'Floor 1', totalRooms: 10 });
  const room = await roomCreate({
    floorId: floor._id,
    roomNumber: '101',
    sharingType: 2,
    monthlyRent: 8000,
    beds: [
      { bedId: 'A', isOccupied: true },
      { bedId: 'B', isOccupied: false },
    ],
    isActive: true,
  });
  const tenant = await tenantCreate({
    userId: user._id,
    roomId: room._id,
    bedId: 'A',
    monthlyRent: 8000,
    depositPaid: 8000,
    moveInDate: new Date('2026-01-01'),
    isActive: true,
  });
  return { user, floor, room, tenant };
}

function parseCsvLines(csv: string): string[] {
  return csv
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.length > 0);
}

describe('GET /api/v1/exports/:resource — streaming CSV exports', () => {
  it('enforces admin-only access (401 unauthenticated, 403 tenant/guardian)', async () => {
    const app = buildApp();

    const unauth = await app.request('/api/v1/exports/audit-logs');
    expect(unauth.status).toBe(401);

    const { token: tenantToken } = await createAuthUser('tenant');
    const tenantRes = await app.request('/api/v1/exports/audit-logs', {
      headers: { Authorization: `Bearer ${tenantToken}` },
    });
    expect(tenantRes.status).toBe(403);

    const { token: guardianToken } = await createAuthUser('guardian');
    const guardianRes = await app.request('/api/v1/exports/audit-logs', {
      headers: { Authorization: `Bearer ${guardianToken}` },
    });
    expect(guardianRes.status).toBe(403);
  });

  it('rejects unsupported resources and invalid profiles with 400', async () => {
    const app = buildApp();
    const { token: adminToken } = await createAuthUser('admin');

    const badResource = await app.request('/api/v1/exports/nonexistent-table', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(badResource.status).toBe(400);

    const badProfile = await app.request('/api/v1/exports/audit-logs?profile=xml', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(badProfile.status).toBe(400);
  });

  it('streams all 125 audit-logs in one request without 100-row truncation and writes an export audit entry', async () => {
    const app = buildApp();
    const { user: adminUser, token: adminToken } = await createAuthUser('admin', 'Office Admin');

    const docs = Array.from({ length: 125 }, (_, i) => ({
      userId: adminUser._id,
      action: i % 2 === 0 ? 'create' : 'update',
      resource: 'payment',
      resourceId: `pay-${i}`,
      details: { index: i },
      ip: '127.0.0.1',
      timestamp: new Date(Date.now() - i * 1000),
    }));
    await AuditLog.insertMany(docs);

    const res = await app.request('/api/v1/exports/audit-logs?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/csv');
    expect(res.headers.get('content-disposition')).toContain(
      'attachment; filename="audit-logs_export_',
    );
    expect(res.headers.get('x-export-row-count')).toBe('125');
    expect(res.headers.get('x-export-truncated')).toBe('false');

    const body = await res.text();
    const lines = parseCsvLines(body);
    // 1 header row + 125 data rows
    expect(lines.length).toBe(126);
    expect(lines[0]).toContain('"Timestamp","Action","Resource"');

    // Verify server-side audit log was recorded with exact streamed row count
    const exportLogs = await AuditLog.find({ action: 'export', resource: 'audit-logs' }).lean();
    expect(exportLogs.length).toBe(1);
    const details = exportLogs[0]?.details as Record<string, unknown>;
    expect(details.recordCount).toBe(125);
    expect(details.profile).toBe('summary');
    expect(details.format).toBe('csv');
  });

  it('streams all 115 complaints in one request and respects status/category/priority/search filters', async () => {
    const app = buildApp();
    const { token: adminToken } = await createAuthUser('admin');
    const { room, tenant } = await createResidentFixture('Meera Nair');

    const docs = Array.from({ length: 115 }, (_, i) => ({
      tenantId: tenant._id,
      roomId: room._id,
      category: i < 20 ? 'water' : 'electricity',
      title: i < 10 ? `Urgent pipe leak #${i}` : `Light fixture check #${i}`,
      description: 'Detailed complaint description for export verification.',
      priority: i < 10 ? 'urgent' : 'low',
      status: i < 15 ? 'open' : 'resolved',
    }));
    await Complaint.insertMany(docs);

    // Unfiltered export gets all 115 rows
    const allRes = await app.request('/api/v1/exports/complaints?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(allRes.status).toBe(200);
    expect(allRes.headers.get('x-export-row-count')).toBe('115');
    const allLines = parseCsvLines(await allRes.text());
    expect(allLines.length).toBe(116);

    // Filtered export matches exact subset (water + urgent + open + search "pipe")
    const filteredRes = await app.request(
      '/api/v1/exports/complaints?profile=summary&status=open&category=water&priority=urgent&search=pipe',
      { headers: { Authorization: `Bearer ${adminToken}` } },
    );
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.headers.get('x-export-row-count')).toBe('10');
    const filteredText = await filteredRes.text();
    const filteredLines = parseCsvLines(filteredText);
    expect(filteredLines.length).toBe(11);
    expect(filteredText).toContain('Meera Nair');
    expect(filteredText).toContain('Urgent pipe leak #0');
    expect(filteredText).not.toContain('Light fixture check');
  });

  it('neutralizes CWE-1236 formula triggers and strips sensitive fields in full and summary profiles', async () => {
    const app = buildApp();
    const { token: adminToken } = await createAuthUser('admin');
    const { room, tenant } = await createResidentFixture('=HYPERLINK("http://evil")');

    await Complaint.create({
      tenantId: tenant._id,
      roomId: room._id,
      category: 'water',
      title: '+CMD("calc")',
      description: 'Formula test description with enough characters.',
      priority: 'high',
      status: 'open',
      adminNotes: '@SUM(A1:A10) and "quoted"',
    });

    // Summary profile checks formula neutralization + RFC-4180 quote escaping
    const summaryRes = await app.request('/api/v1/exports/complaints?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(summaryRes.status).toBe(200);
    const summaryCsv = await summaryRes.text();
    expect(summaryCsv).toContain(`"'+CMD(""calc"")"`);
    expect(summaryCsv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(summaryCsv).toContain(`"'@SUM(A1:A10) and ""quoted"""`);

    // Full profile on tenants strips passwordHash, ntfyTopic, __v
    const fullRes = await app.request('/api/v1/exports/tenants?profile=full', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(fullRes.status).toBe(200);
    const fullCsv = await fullRes.text();
    expect(fullCsv).not.toContain('passwordHash');
    expect(fullCsv).not.toContain('supersecrethashvalue');
    expect(fullCsv).not.toContain('ntfyTopic');
    expect(fullCsv).not.toContain('secret-ntfy-topic');
    expect(fullCsv).not.toContain('"__v"');
    expect(fullCsv).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });

  it('enforces the configured row cap and sets X-Export-Truncated and X-Export-Limit headers', async () => {
    const app = buildApp({ maxRows: 5 });
    const { user: adminUser, token: adminToken } = await createAuthUser('admin');

    await AuditLog.insertMany(
      Array.from({ length: 12 }, (_, i) => ({
        userId: adminUser._id,
        action: 'update',
        resource: 'room',
        resourceId: `room-${i}`,
        timestamp: new Date(Date.now() - i * 1000),
      })),
    );

    const res = await app.request('/api/v1/exports/audit-logs?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('x-export-row-count')).toBe('5');
    expect(res.headers.get('x-export-truncated')).toBe('true');
    expect(res.headers.get('x-export-limit')).toBe('5');

    const lines = parseCsvLines(await res.text());
    // 1 header + 5 capped rows
    expect(lines.length).toBe(6);

    const exportLog = await AuditLog.findOne({ action: 'export', resource: 'audit-logs' }).lean();
    expect(exportLog).toBeTruthy();
    const exportDetails = exportLog?.details as Record<string, unknown> | undefined;
    expect(exportDetails?.recordCount).toBe(5);
    expect(exportDetails?.truncated).toBe(true);
  });

  it('closes the MongoDB cursor cleanly when the client aborts mid-stream', async () => {
    let cursorClosed = false;
    let wasAborted = false;
    const app = buildApp({
      onCursorClose: (_resource, _count, aborted) => {
        cursorClosed = true;
        wasAborted = aborted;
      },
    });
    const { user: adminUser, token: adminToken } = await createAuthUser('admin');

    await AuditLog.insertMany(
      Array.from({ length: 60 }, (_, i) => ({
        userId: adminUser._id,
        action: 'create',
        resource: 'tenant',
        resourceId: `t-${i}`,
        timestamp: new Date(Date.now() - i * 1000),
      })),
    );

    const abortController = new AbortController();
    const res = await app.request('/api/v1/exports/audit-logs?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
      signal: abortController.signal,
    });

    expect(res.status).toBe(200);
    const reader = res.body?.getReader();
    expect(reader).toBeDefined();

    // Read first chunk (header / first row) then abort
    await reader!.read();
    abortController.abort();
    await reader!.cancel();

    // Give the stream abort cleanup a tick to settle
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(cursorClosed).toBe(true);
    expect(wasAborted).toBe(true);
  });

  it('reports accurate KYC labels on GET /api/v1/exports/tenants?profile=summary', async () => {
    const app = buildApp();
    const { token: adminToken } = await createAuthUser('admin');
    const floor = await floorCreate({ floorNumber: 2, label: 'Floor 2', totalRooms: 5 });
    const room = await roomCreate({
      floorId: floor._id,
      roomNumber: '201',
      sharingType: 4,
      monthlyRent: 7500,
      beds: [
        { bedId: 'A', isOccupied: true },
        { bedId: 'B', isOccupied: true },
        { bedId: 'C', isOccupied: true },
        { bedId: 'D', isOccupied: true },
      ],
      isActive: true,
    });
    const room2 = await roomCreate({
      floorId: floor._id,
      roomNumber: '202',
      sharingType: 2,
      monthlyRent: 7500,
      beds: [
        { bedId: 'A', isOccupied: true },
        { bedId: 'B', isOccupied: false },
      ],
      isActive: true,
    });

    const seedTenant = async (
      name: string,
      targetRoomId: unknown,
      bedId: string,
      documents?: Record<string, unknown>,
    ) => {
      const { user } = await createAuthUser('tenant', name);
      await tenantCreate({
        userId: user._id,
        roomId: targetRoomId,
        bedId,
        monthlyRent: 7500,
        depositPaid: 7500,
        moveInDate: new Date('2026-01-15'),
        isActive: true,
        ...(documents !== undefined ? { documents } : {}),
      });
    };

    // 1. Private photo + private ID -> Complete
    await seedTenant('Private Complete', room._id, 'A', {
      photoPublicId: 'pg/photos/private-1',
      photoPrivate: true,
      idPublicId: 'pg/ids/private-1',
    });
    // 2. Legacy public photoUrl + legacy aadhaarUrl (re-upload required) -> Complete
    await seedTenant('Legacy Reupload', room._id, 'B', {
      photoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/old-photo.jpg',
      aadhaarUrl: 'https://res.cloudinary.com/demo/image/upload/v1/old-aadhaar.pdf',
    });
    // 3. Only photo -> Partial
    await seedTenant('Photo Only', room._id, 'C', {
      photoPublicId: 'pg/photos/only-photo',
      photoPrivate: true,
    });
    // 4. Only legacy ID -> Partial
    await seedTenant('Id Only', room._id, 'D', {
      idUrl: 'https://res.cloudinary.com/demo/image/upload/v1/legacy-id.pdf',
    });
    // 5. Missing documents -> Pending
    await seedTenant('No Docs', room2._id, 'A');

    const res = await app.request('/api/v1/exports/tenants?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-export-row-count')).toBe('5');

    const lines = parseCsvLines(await res.text());
    expect(lines[0]).toContain('"KYC"');

    const findRow = (name: string) => lines.find((l) => l.includes(`"${name}"`));
    expect(findRow('Private Complete')).toMatch(/"Complete"$/);
    expect(findRow('Legacy Reupload')).toMatch(/"Complete"$/);
    expect(findRow('Photo Only')).toMatch(/"Partial"$/);
    expect(findRow('Id Only')).toMatch(/"Partial"$/);
    expect(findRow('No Docs')).toMatch(/"Pending"$/);
  });

  it('redacts sensitive keys in audit-logs summary details including deep nested payloads', async () => {
    const app = buildApp();
    const { user: adminUser, token: adminToken } = await createAuthUser('admin');

    await AuditLog.create({
      userId: adminUser._id,
      action: 'update',
      resource: 'user',
      resourceId: 'usr-1',
      details: {
        actor: 'admin',
        passwordHash: 'leaked-top-hash',
        nested: {
          refreshToken: 'leaked-refresh-token',
          safeNote: 'kept-note',
        },
        l1: {
          l2: {
            l3: {
              l4: {
                l5: {
                  l6: {
                    apiSecret: 'leaked-depth6-secret',
                  },
                },
              },
            },
          },
        },
      },
      ip: '127.0.0.1',
      timestamp: new Date(),
    });

    const res = await app.request('/api/v1/exports/audit-logs?profile=summary', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);

    const body = await res.text();
    expect(body).toContain('kept-note');
    expect(body).not.toContain('leaked-top-hash');
    expect(body).not.toContain('leaked-refresh-token');
    expect(body).not.toContain('leaked-depth6-secret');
  });

  it('neutralizes formula triggers in dynamic headers on profile=full exports', async () => {
    const app = buildApp();
    const { user: adminUser, token: adminToken } = await createAuthUser('admin');

    await AuditLog.collection.insertOne({
      userId: adminUser._id,
      action: 'create',
      resource: 'custom',
      resourceId: 'c-1',
      timestamp: new Date(),
      '=HYPERLINK("http://evil")': 'payload',
      '+CMD("calc")': 'payload2',
    });

    const res = await app.request('/api/v1/exports/audit-logs?profile=full', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(res.status).toBe(200);

    const lines = parseCsvLines(await res.text());
    const headerLine = lines[0] ?? '';
    expect(headerLine).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(headerLine).toContain(`"'+CMD(""calc"")"`);
  });

  it('exports summary and full CSV profiles for all remaining EXPORT_RESOURCES', async () => {
    const app = buildApp();
    const { user: adminUser, token: adminToken } = await createAuthUser('admin', 'Export Admin');
    const { user: guardianUser } = await createAuthUser('guardian', 'Parent Sharma');
    const { user: residentUser, floor, room, tenant } = await createResidentFixture('Rohan Verma');

    const invoice = await Invoice.create({
      invoiceNumber: 'INV-202604-001',
      tenantId: tenant._id,
      month: '2026-04',
      rentAmount: 8000,
      totalAmount: 8500,
      lineItems: [{ description: 'Monthly Rent', amount: 8000, type: 'rent' }],
      status: 'sent',
      dueDate: new Date('2026-04-05'),
    });

    await Payment.create({
      tenantId: tenant._id,
      invoiceId: invoice._id,
      amount: 8500,
      type: 'rent',
      method: 'upi',
      status: 'paid',
      month: '2026-04',
      dueDate: new Date('2026-04-05'),
      paidAt: new Date('2026-04-03'),
      utrNumber: 'UTR123456789',
    });

    await Enquiry.create({
      name: 'Priya Singh',
      phone: '+919876543210',
      email: 'priya@example.com',
      preferredSharing: '2',
      source: 'landing_page',
      status: 'new',
      message: 'Looking for a room next month',
    });

    await Visitor.create({
      tenantId: tenant._id,
      visitorName: 'Vikram Verma',
      visitorPhone: '+919811112222',
      purpose: 'Family visit',
      expectedArrival: new Date('2026-04-10T10:00:00Z'),
      status: 'expected',
    });

    await AttendanceRecord.create({
      tenantId: tenant._id,
      date: '2026-04-10',
      status: 'present',
      method: 'manual',
      recordedBy: adminUser._id,
    });

    await ElectricityBill.create({
      month: '2026-04',
      totalBillAmount: 12000,
      computedRoomTotal: 12000,
      variance: 0,
      status: 'finalized',
      roomEntries: [
        {
          roomId: room._id,
          previousReading: 100,
          currentReading: 220,
          unitsConsumed: 120,
          ratePerUnit: 10,
          amount: 1200,
        },
      ],
    });

    await Asset.create({
      name: 'Ceiling Fan',
      category: 'appliance',
      floorId: floor._id,
      roomId: room._id,
      location: 'Room 101',
      quantity: 2,
      lowStockThreshold: 1,
      status: 'in_use',
    });

    await LeaveApplication.create({
      tenantId: tenant._id,
      fromDate: '2026-04-15',
      toDate: '2026-04-17',
      reason: 'Home visit',
      status: 'pending',
    });

    await Guardian.create({
      userId: guardianUser._id,
      tenantId: tenant._id,
      name: 'Rajesh Verma',
      phone: '+919822223333',
      email: 'rajesh@example.com',
      relation: 'father',
      isActive: true,
    });

    await NoticePost.create({
      title: 'Water Tank Cleaning',
      content: 'Scheduled on Sunday morning.',
      authorId: adminUser._id,
      targetType: 'all',
      pinned: true,
    });

    await DailyMenu.create({
      date: '2026-04-10',
      meals: {
        breakfast: [{ name: 'Poha' }],
        lunch: [{ name: 'Dal Rice' }],
        snacks: [{ name: 'Tea' }],
        dinner: [{ name: 'Roti Sabzi' }],
      },
    });

    await LaundrySlot.create({
      tenantId: tenant._id,
      slotDate: '2026-04-10',
      slotTime: '09:00-10:00',
      items: 5,
      status: 'booked',
    });

    await WashingMachine.create({
      floorId: floor._id,
      machineNumber: 1,
      label: 'WM-1',
      status: 'available',
    });

    await MealFeedback.create({
      tenantId: tenant._id,
      date: '2026-04-10',
      mealType: 'lunch',
      rating: 4,
      status: 'submitted',
      comment: 'Fresh and warm',
    });

    await Notification.create({
      targetType: 'all',
      title: 'Rent Due',
      body: 'Please settle April rent.',
      type: 'payment_reminder',
      recipientUserIds: [residentUser._id],
      unreadBy: [residentUser._id],
      sentAt: new Date('2026-04-01T08:00:00Z'),
    });

    const previouslyUntested: readonly ExportResource[] = [
      'payments',
      'invoices',
      'enquiries',
      'visitors',
      'attendance',
      'electricity',
      'assets',
      'leaves',
      'floors',
      'rooms',
      'guardians',
      'notices',
      'menus',
      'laundry-slots',
      'washing-machines',
      'meals',
      'notifications',
    ];

    // Verify full 20-resource coverage across the suite (3 earlier + 17 here)
    const covered = new Set<ExportResource>([
      'tenants',
      'complaints',
      'audit-logs',
      ...previouslyUntested,
    ]);
    expect(covered.size).toBe(EXPORT_RESOURCES.length);
    for (const resource of EXPORT_RESOURCES) {
      expect(covered.has(resource)).toBe(true);
    }

    for (const resource of previouslyUntested) {
      const summaryRes = await app.request(`/api/v1/exports/${resource}?profile=summary`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(summaryRes.status, `${resource} summary status`).toBe(200);
      expect(summaryRes.headers.get('content-type')).toContain('text/csv');
      expect(Number(summaryRes.headers.get('x-export-row-count'))).toBeGreaterThanOrEqual(1);
      const summaryLines = parseCsvLines(await summaryRes.text());
      expect(summaryLines.length, `${resource} summary lines`).toBeGreaterThanOrEqual(2);

      const fullRes = await app.request(`/api/v1/exports/${resource}?profile=full`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      expect(fullRes.status, `${resource} full status`).toBe(200);
      expect(fullRes.headers.get('content-type')).toContain('text/csv');
      expect(Number(fullRes.headers.get('x-export-row-count'))).toBeGreaterThanOrEqual(1);
      const fullBody = await fullRes.text();
      const fullLines = parseCsvLines(fullBody);
      expect(fullLines.length, `${resource} full lines`).toBeGreaterThanOrEqual(2);
      expect(fullBody).not.toContain('passwordHash');
      expect(fullBody).not.toContain('"__v"');
    }
  });
});
