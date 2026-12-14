import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { DailyMenu } from '../models/dailyMenu.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { todayInTZ } from '../lib/dates.js';
import menuRoutes from '../routes/menus.js';

type AnyDoc = Record<string, unknown>;
type Json = Record<string, unknown>;

const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const menuCreate = DailyMenu.create.bind(DailyMenu) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/menus', menuRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

function shiftDate(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + deltaDays));
  return dt.toISOString().slice(0, 10);
}

describe('Menus API Routes', () => {
  beforeEach(async () => {
    await DailyMenu.init();
  });

  async function setupUser(role: 'admin' | 'tenant') {
    const user = await userCreate({
      name: `${role} Menus`,
      email: `${role}-menus-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`,
      phone: `+9198${String(Math.floor(10000000 + Math.random() * 89999999))}`,
      passwordHash: 'hash',
      role,
      isActive: true,
    });
    const token = await signAccessToken({ sub: String(user._id), role });
    return { user, token };
  }

  async function jsonReq(
    method: string,
    path: string,
    token: string,
    body?: unknown,
  ): Promise<{ status: number; body: Json }> {
    const res = await app.request(path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    const parsed = text ? (JSON.parse(text) as Json) : {};
    return { status: res.status, body: parsed };
  }

  it('GET /menus/today returns 404 when today menu is archived and 200 when active', async () => {
    const { token: tenantToken } = await setupUser('tenant');
    const today = todayInTZ();

    await menuCreate({
      date: today,
      meals: { breakfast: [{ name: 'Idli' }], lunch: [], dinner: [], snacks: [] },
      archivedAt: new Date(),
      archivedBy: new mongoose.Types.ObjectId(),
    });

    const archivedRes = await jsonReq('GET', '/api/v1/menus/today', tenantToken);
    expect(archivedRes.status).toBe(404);

    await menuCreate({
      date: today,
      meals: { breakfast: [{ name: 'Poha' }], lunch: [], dinner: [], snacks: [] },
      archivedAt: null,
    });

    const activeRes = await jsonReq('GET', '/api/v1/menus/today', tenantToken);
    expect(activeRes.status).toBe(200);
    const data = activeRes.body.data as Json;
    const meals = data.meals as { breakfast: Array<{ name: string }> };
    expect(meals.breakfast[0]?.name).toBe('Poha');
  });

  it('GET /menus?search=YYYY-MM matches the whole month and merges with fromDate, toDate, and isActive', async () => {
    const { token: adminToken } = await setupUser('admin');

    await menuCreate({
      date: '2099-06-01',
      meals: { breakfast: [{ name: 'Upma' }], lunch: [], dinner: [], snacks: [] },
    });
    await menuCreate({
      date: '2099-06-15',
      meals: { breakfast: [{ name: 'Dosa' }], lunch: [], dinner: [], snacks: [] },
    });
    await menuCreate({
      date: '2099-06-28',
      meals: { breakfast: [{ name: 'Paratha' }], lunch: [], dinner: [], snacks: [] },
    });
    await menuCreate({
      date: '2099-07-02',
      meals: { breakfast: [{ name: 'Puri' }], lunch: [], dinner: [], snacks: [] },
    });

    // Whole month search
    const monthRes = await jsonReq('GET', '/api/v1/menus?search=2099-06', adminToken);
    expect(monthRes.status).toBe(200);
    const monthDates = (monthRes.body.data as Array<{ date: string }>).map((m) => m.date).sort();
    expect(monthDates).toEqual(['2099-06-01', '2099-06-15', '2099-06-28']);

    // Merged with fromDate and toDate
    const boundedRes = await jsonReq(
      'GET',
      '/api/v1/menus?search=2099-06&fromDate=2099-06-10&toDate=2099-06-20',
      adminToken,
    );
    expect(boundedRes.status).toBe(200);
    const boundedDates = (boundedRes.body.data as Array<{ date: string }>).map((m) => m.date);
    expect(boundedDates).toEqual(['2099-06-15']);

    // Merged with isActive=false (2099 is in the future, so intersection must be empty)
    const inactiveRes = await jsonReq(
      'GET',
      '/api/v1/menus?search=2099-06&isActive=false',
      adminToken,
    );
    expect(inactiveRes.status).toBe(200);
    expect(inactiveRes.body.data as unknown[]).toEqual([]);
  });

  it('PUT /menus/:id blocks editing a past menu by ObjectId even when body.date is in the future', async () => {
    const { token: adminToken } = await setupUser('admin');
    const today = todayInTZ();
    const pastDate = shiftDate(today, -3);
    const futureDate = shiftDate(today, 3);

    const pastMenu = await menuCreate({
      date: pastDate,
      meals: { breakfast: [{ name: 'Old Meal' }], lunch: [], dinner: [], snacks: [] },
    });

    const res = await jsonReq('PUT', `/api/v1/menus/${String(pastMenu._id)}`, adminToken, {
      date: futureDate,
      meals: { breakfast: [{ name: 'Tampered Meal' }], lunch: [], dinner: [], snacks: [] },
    });

    expect(res.status).toBe(422);
    const err = res.body.error as Json;
    expect(err.code).toBe('PAST_DATE');

    const stored = await DailyMenu.findById(pastMenu._id).lean();
    expect(stored?.date).toBe(pastDate);
  });

  it('PUT /menus/:date upserts a new active menu without overwriting an archived row for the same date', async () => {
    const { token: adminToken } = await setupUser('admin');
    const futureDate = shiftDate(todayInTZ(), 5);

    const archivedMenu = await menuCreate({
      date: futureDate,
      meals: { breakfast: [{ name: 'Archived Dish' }], lunch: [], dinner: [], snacks: [] },
      archivedAt: new Date(),
      archivedBy: new mongoose.Types.ObjectId(),
    });

    const upsertRes = await jsonReq('PUT', `/api/v1/menus/${futureDate}`, adminToken, {
      date: futureDate,
      meals: { breakfast: [{ name: 'Fresh Dish' }], lunch: [], dinner: [], snacks: [] },
    });

    expect(upsertRes.status).toBe(200);
    const upserted = upsertRes.body.data as Json;
    expect(String(upserted._id ?? upserted.id)).not.toBe(String(archivedMenu._id));
    expect(upserted.archivedAt).toBeNull();

    // Verify archived record is intact and still archived
    const archivedAfter = await DailyMenu.collection.findOne({ _id: archivedMenu._id });
    expect(archivedAfter?.archivedAt).toBeInstanceOf(Date);
    const archivedMeals = archivedAfter?.meals as
      { breakfast: Array<{ name: string }> } | undefined;
    expect(archivedMeals?.breakfast[0]?.name).toBe('Archived Dish');
  });

  it('supports creating, fetching, updating, and archiving active menus', async () => {
    const { token: adminToken } = await setupUser('admin');
    const futureDate = shiftDate(todayInTZ(), 2);

    const createRes = await jsonReq('POST', '/api/v1/menus', adminToken, {
      date: futureDate,
      meals: {
        breakfast: [{ name: 'Aloo Paratha' }],
        lunch: [{ name: 'Dal Tadka' }],
        dinner: [{ name: 'Paneer Curry' }],
        snacks: [{ name: 'Samosa' }],
      },
    });
    expect(createRes.status).toBe(201);
    const created = createRes.body.data as Json;
    const menuId = String(created._id ?? created.id);

    const getRes = await jsonReq('GET', `/api/v1/menus/${futureDate}`, adminToken);
    expect(getRes.status).toBe(200);

    const updateRes = await jsonReq('PUT', `/api/v1/menus/${menuId}`, adminToken, {
      date: futureDate,
      meals: {
        breakfast: [{ name: 'Masala Dosa' }],
        lunch: [{ name: 'Dal Tadka' }],
        dinner: [{ name: 'Paneer Curry' }],
        snacks: [],
      },
    });
    expect(updateRes.status).toBe(200);

    const deleteRes = await jsonReq('DELETE', `/api/v1/menus/${menuId}`, adminToken);
    expect(deleteRes.status).toBe(200);

    const listRes = await jsonReq('GET', '/api/v1/menus', adminToken);
    expect(listRes.status).toBe(200);
    expect((listRes.body.data as Json[]).some((m) => String(m._id ?? m.id) === menuId)).toBe(false);
  });
});
