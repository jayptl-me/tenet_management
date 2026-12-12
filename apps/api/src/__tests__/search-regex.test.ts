import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { buildSearchRegex, escapeRegex, MAX_SEARCH_LENGTH } from '../lib/routeUtils.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { invalidateFeatureFlagCache } from '../middleware/featureFlags.js';
import { AppConfig } from '../models/appConfig.js';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { AttendanceRecord } from '../models/attendanceRecord.js';
import { Complaint } from '../models/complaint.js';
import { Guardian } from '../models/guardian.js';
import { LeaveApplication } from '../models/leaveApplication.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { NoticePost } from '../models/noticePost.js';
import { Visitor } from '../models/visitor.js';
import { DailyMenu } from '../models/dailyMenu.js';
import attendanceRoutes from '../routes/attendance.js';
import complaintRoutes from '../routes/complaints.js';
import guardianRoutes from '../routes/guardians.js';
import leaveRoutes from '../routes/leaves.js';
import mealRoutes from '../routes/meals.js';
import noticeRoutes from '../routes/notices.js';
import roomRoutes from '../routes/rooms.js';
import tenantRoutes from '../routes/tenants.js';
import visitorRoutes from '../routes/visitors.js';
import menuRoutes from '../routes/menus.js';
import { scanSource } from '../../../../scripts/audit/check-regex-escape.js';

type Json = Record<string, unknown>;

const app = new Hono();
app.onError(globalErrorHandler);
const api = new Hono().basePath('/api/v1');
api.route('/attendance', attendanceRoutes);
api.route('/complaints', complaintRoutes);
api.route('/guardians', guardianRoutes);
api.route('/leaves', leaveRoutes);
api.route('/meals', mealRoutes);
api.route('/notices', noticeRoutes);
api.route('/rooms', roomRoutes);
api.route('/tenants', tenantRoutes);
api.route('/visitors', visitorRoutes);
api.route('/menus', menuRoutes);
app.route('/', api);

async function getJson(path: string, token: string) {
  const res = await app.request(path, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  return { status: res.status, json: (await res.json()) as Json };
}

async function seedAdminAndFeatures() {
  await AppConfig.findOneAndUpdate(
    {},
    {
      $set: {
        'features.attendanceEnabled': true,
        'features.messEnabled': true,
        'features.messFeedbackEnabled': true,
        'features.noticeBoardEnabled': true,
        'features.visitorManagementEnabled': true,
        'features.leaveEnabled': true,
        'features.guardianEnabled': true,
      },
    },
    { upsert: true },
  );
  invalidateFeatureFlagCache();

  const admin = await User.create({
    name: 'Admin Operator',
    email: 'admin-regex@example.com',
    phone: '+919876543210',
    passwordHash: 'hashed-password-placeholder',
    role: 'admin',
  });

  const token = await signAccessToken({
    sub: String(admin._id),
    role: 'admin',
    email: admin.email,
  });

  return { admin, token };
}

describe('Shared regex escape helper (routeUtils)', () => {
  it('escapes every regex metacharacter', () => {
    const allMeta = '.*+?^${}()|[]\\';
    const escaped = escapeRegex(allMeta);
    expect(escaped).toBe('\\.\\*\\+\\?\\^\\$\\{\\}\\(\\)\\|\\[\\]\\\\');

    // Resulting pattern compiles and matches the literal string only
    const re = new RegExp(escaped, 'i');
    expect(re.test(allMeta)).toBe(true);
    expect(re.test('aaaaaaaaaaaaaa')).toBe(false);
  });

  it('trims surrounding whitespace and returns case-insensitive MongoDB regex filter', () => {
    expect(buildSearchRegex('   (test) [101]   ')).toEqual({
      $regex: '\\(test\\) \\[101\\]',
      $options: 'i',
    });
  });

  it('returns null for undefined, null, empty, and whitespace-only strings', () => {
    expect(buildSearchRegex(undefined)).toBeNull();
    expect(buildSearchRegex(null)).toBeNull();
    expect(buildSearchRegex('')).toBeNull();
    expect(buildSearchRegex('    \t\n  ')).toBeNull();
  });

  it('caps oversized input to MAX_SEARCH_LENGTH before escaping so escape sequences are never split', () => {
    const repeatedBackslashes = '\\'.repeat(MAX_SEARCH_LENGTH + 50);
    const result = buildSearchRegex(repeatedBackslashes);
    expect(result).not.toBeNull();
    // 100 backslashes escaped -> 200 chars, valid regex
    expect(result!.$regex.length).toBe(MAX_SEARCH_LENGTH * 2);
    expect(() => new RegExp(result!.$regex, result!.$options)).not.toThrow();

    const customCapped = buildSearchRegex('  abcdef  ', 4);
    expect(customCapped).toEqual({ $regex: 'abcd', $options: 'i' });
  });
});

describe('Admin search routes handle punctuation, blank, and oversized queries safely', () => {
  const punctuationQueries = ['(test', '[101', 'a+b*', 'foo\\bar'];

  async function seedDomainData(adminId: unknown) {
    const floor = await Floor.create({
      floorNumber: 1,
      label: 'First Floor',
      totalRooms: 2,
    });

    const roomA = await Room.create({
      roomNumber: '[101(testa+b*foo\\bar',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    });

    const roomB = await Room.create({
      roomNumber: 'R-202 Plain',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      beds: Room.generateBeds(2),
    });

    const userMatch = await User.create({
      name: 'Resident (test [101 a+b* foo\\bar',
      email: 'match-regex@example.com',
      phone: '+919876500001',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
    });

    const userOther = await User.create({
      name: 'Ordinary Resident',
      email: 'other-regex@example.com',
      phone: '+919876500002',
      passwordHash: 'hashed-password-placeholder',
      role: 'tenant',
    });

    const tenantMatch = await Tenant.create({
      userId: userMatch._id,
      roomId: roomA._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8000,
      securityDeposit: 8000,
      isActive: true,
    });

    const tenantOther = await Tenant.create({
      userId: userOther._id,
      roomId: roomB._id,
      bedId: 'A',
      moveInDate: new Date('2026-01-01'),
      monthlyRent: 8000,
      securityDeposit: 8000,
      isActive: true,
    });

    const guardianUserMatch = await User.create({
      name: 'Guardian User 1',
      email: 'g1-regex@example.com',
      phone: '+919876500003',
      passwordHash: 'hashed-password-placeholder',
      role: 'guardian',
    });

    const guardianUserOther = await User.create({
      name: 'Guardian User 2',
      email: 'g2-regex@example.com',
      phone: '+919876500004',
      passwordHash: 'hashed-password-placeholder',
      role: 'guardian',
    });

    await Guardian.create([
      {
        userId: guardianUserMatch._id,
        tenantId: tenantMatch._id,
        name: 'Parent (test [101 a+b* foo\\bar',
        phone: '+919876500003',
        relation: 'father',
      },
      {
        userId: guardianUserOther._id,
        tenantId: tenantOther._id,
        name: 'Plain Parent',
        phone: '+919876500004',
        relation: 'mother',
      },
    ]);

    await AttendanceRecord.create([
      { tenantId: tenantMatch._id, date: '2026-12-01', status: 'present', method: 'manual' },
      { tenantId: tenantOther._id, date: '2026-12-01', status: 'present', method: 'manual' },
    ]);

    await Complaint.create([
      {
        tenantId: tenantMatch._id,
        roomId: roomA._id,
        category: 'wifi',
        title: 'Router (test [101 a+b* foo\\bar',
        description: 'Signal drops near window',
      },
      {
        tenantId: tenantOther._id,
        roomId: roomB._id,
        category: 'wifi',
        title: 'Plain complaint title',
        description: 'Ordinary description',
      },
    ]);

    await LeaveApplication.create([
      {
        tenantId: tenantMatch._id,
        fromDate: '2026-12-10',
        toDate: '2026-12-12',
        reason: 'Family visit',
      },
      {
        tenantId: tenantOther._id,
        fromDate: '2026-12-10',
        toDate: '2026-12-12',
        reason: 'Conference',
      },
    ]);

    await MealFeedback.create([
      {
        tenantId: tenantMatch._id,
        date: '2026-12-01',
        mealType: 'lunch',
        rating: 4,
        comment: 'Good meal',
      },
      {
        tenantId: tenantOther._id,
        date: '2026-12-01',
        mealType: 'lunch',
        rating: 5,
        comment: 'Great meal',
      },
    ]);

    await NoticePost.create([
      {
        title: 'Notice (test [101 a+b* foo\\bar',
        content: 'Please read this notice carefully.',
        authorId: adminId,
        targetType: 'all',
      },
      {
        title: 'Ordinary Notice Title',
        content: 'Regular house announcement.',
        authorId: adminId,
        targetType: 'all',
      },
    ]);

    await Visitor.create([
      {
        tenantId: tenantMatch._id,
        visitorName: 'Guest (test [101 a+b* foo\\bar',
        visitorPhone: '+919876500005',
        purpose: 'Delivery',
        expectedArrival: new Date('2026-12-12T10:00:00Z'),
      },
      {
        tenantId: tenantOther._id,
        visitorName: 'Ordinary Guest',
        visitorPhone: '+919876500006',
        purpose: 'Visit',
        expectedArrival: new Date('2026-12-12T11:00:00Z'),
      },
    ]);

    await DailyMenu.create([
      {
        date: '2026-12-15',
        meals: {
          breakfast: [{ name: 'Poha (special) [101' }],
          lunch: [{ name: 'Dal Fry' }],
          dinner: [{ name: 'Roti' }],
          snacks: [],
        },
      },
      {
        date: '2026-12-16',
        meals: {
          breakfast: [{ name: 'Idli' }],
          lunch: [{ name: 'Curd Rice' }],
          dinner: [{ name: 'Chapati' }],
          snacks: [],
        },
      },
    ]);

    return { floor };
  }

  it('returns HTTP 200 and literal matches across all 9 previously unescaped endpoints', async () => {
    const { admin, token } = await seedAdminAndFeatures();
    const { floor } = await seedDomainData(admin._id);

    const endpoints: Array<{ name: string; buildPath: (q: string) => string }> = [
      {
        name: 'attendance',
        buildPath: (q) => `/api/v1/attendance?search=${encodeURIComponent(q)}`,
      },
      {
        name: 'complaints',
        buildPath: (q) => `/api/v1/complaints?search=${encodeURIComponent(q)}`,
      },
      { name: 'guardians', buildPath: (q) => `/api/v1/guardians?search=${encodeURIComponent(q)}` },
      { name: 'leaves', buildPath: (q) => `/api/v1/leaves?search=${encodeURIComponent(q)}` },
      { name: 'meals', buildPath: (q) => `/api/v1/meals/feedback?search=${encodeURIComponent(q)}` },
      { name: 'notices', buildPath: (q) => `/api/v1/notices?search=${encodeURIComponent(q)}` },
      { name: 'rooms', buildPath: (q) => `/api/v1/rooms?roomNumber=${encodeURIComponent(q)}` },
      { name: 'tenants', buildPath: (q) => `/api/v1/tenants?search=${encodeURIComponent(q)}` },
      {
        name: 'tenants (with floorId)',
        buildPath: (q) =>
          `/api/v1/tenants?floorId=${String(floor._id)}&search=${encodeURIComponent(q)}`,
      },
      { name: 'visitors', buildPath: (q) => `/api/v1/visitors?search=${encodeURIComponent(q)}` },
    ];

    for (const endpoint of endpoints) {
      for (const query of punctuationQueries) {
        const res = await getJson(endpoint.buildPath(query), token);
        expect(res.status, `${endpoint.name} failed for query "${query}"`).toBe(200);
        expect(res.json.success).toBe(true);
        const rows = res.json.data as unknown[];
        expect(rows, `${endpoint.name} should match 1 row for "${query}"`).toHaveLength(1);
      }

      // Whitespace-only query acts as unfiltered (returns both seeded rows)
      const blankRes = await getJson(endpoint.buildPath('   '), token);
      expect(blankRes.status, `${endpoint.name} blank query`).toBe(200);
      expect((blankRes.json.data as unknown[]).length).toBe(2);

      // Oversized query is capped and returns HTTP 200 safely
      const longQuery = `(${'x'.repeat(300)})`;
      const longRes = await getJson(endpoint.buildPath(longQuery), token);
      expect(longRes.status, `${endpoint.name} oversized query`).toBe(200);
      expect((longRes.json.data as unknown[]).length).toBe(0);
    }
  });

  it('preserves rooms aggregation stats and menus exact date matching', async () => {
    const { admin, token } = await seedAdminAndFeatures();
    await seedDomainData(admin._id);

    // Rooms aggregation KPI strip reflects filtered room count
    const roomRes = await getJson(`/api/v1/rooms?roomNumber=${encodeURIComponent('[101')}`, token);
    expect(roomRes.status).toBe(200);
    expect((roomRes.json.data as unknown[]).length).toBe(1);
    const meta = roomRes.json.meta as Record<string, unknown>;
    expect(meta.total).toBe(1);

    // Menus exact YYYY-MM-DD date matching still works
    const menuDateRes = await getJson('/api/v1/menus?search=2026-12-15', token);
    expect(menuDateRes.status).toBe(200);
    expect((menuDateRes.json.data as unknown[]).length).toBe(1);

    // Menus dish search escapes punctuation
    const menuDishRes = await getJson(
      `/api/v1/menus?search=${encodeURIComponent('(special) [101')}`,
      token,
    );
    expect(menuDishRes.status).toBe(200);
    expect((menuDishRes.json.data as unknown[]).length).toBe(1);
  });
});

describe('Static regex audit script', () => {
  it('flags raw $regex, new RegExp, and inline escaping in route files', () => {
    const violations = scanSource(
      'apps/api/src/routes/example.ts',
      [
        "filter.name = { $regex: search, $options: 'i' };",
        "const re = new RegExp(search, 'i');",
        "const escaped = search.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&');",
      ].join('\n'),
    );

    expect(violations).toHaveLength(3);
  });

  it('allows buildSearchRegex usage and ignores comments', () => {
    const violations = scanSource(
      'apps/api/src/routes/example.ts',
      [
        '// Never use $regex or new RegExp directly.',
        "const searchRegex = buildSearchRegex(c.req.query('search'));",
        'if (searchRegex) filter.name = searchRegex;',
      ].join('\n'),
    );

    expect(violations).toHaveLength(0);
  });
});
