import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import mongoose from 'mongoose';
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { MealFeedback } from '../models/mealFeedback.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import { todayInTZ } from '../lib/dates.js';
import mealRoutes from '../routes/meals.js';

type AnyDoc = Record<string, unknown>;
type Json = Record<string, unknown>;

const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const feedbackCreate = MealFeedback.create.bind(MealFeedback) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/meals', mealRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

describe('Meals API Routes', () => {
  async function setupTenantAndAdmin() {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const admin = await userCreate({
      name: 'Admin Meals',
      email: `admin-meals-${suffix}@test.com`,
      phone: `+9198${String(Math.floor(10000000 + Math.random() * 89999999))}`,
      passwordHash: 'hash',
      role: 'admin',
      isActive: true,
    });
    const adminToken = await signAccessToken({ sub: String(admin._id), role: 'admin' });

    const tenantUser = await userCreate({
      name: 'Resident Meals',
      email: `tenant-meals-${suffix}@test.com`,
      phone: `+9197${String(Math.floor(10000000 + Math.random() * 89999999))}`,
      passwordHash: 'hash',
      role: 'tenant',
      isActive: true,
    });
    const tenantToken = await signAccessToken({ sub: String(tenantUser._id), role: 'tenant' });

    const floor = await floorCreate({
      floorNumber: Math.floor(Math.random() * 1000) + 1,
      label: `Floor ${suffix.slice(0, 6)}`,
      totalRooms: 2,
    });
    const room = await roomCreate({
      floorId: floor._id,
      roomNumber: `M${String(Math.floor(1000 + Math.random() * 8999))}`,
      sharingType: 2,
      monthlyRent: 7000,
      beds: Room.generateBeds(2),
    });
    const tenant = await tenantCreate({
      userId: tenantUser._id,
      roomId: room._id,
      bedId: 'A',
      moveInDate: new Date(),
      monthlyRent: 7000,
      depositPaid: 7000,
      isActive: true,
    });

    return { admin, adminToken, tenantUser, tenantToken, tenant };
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

  it('GET /meals/feedback/my handles non-numeric page and limit without NaN errors', async () => {
    const { tenantToken, tenant } = await setupTenantAndAdmin();
    const today = todayInTZ();

    await feedbackCreate({
      tenantId: tenant._id,
      date: today,
      mealType: 'breakfast',
      rating: 4,
      categories: ['taste'],
      comment: 'Fresh poha',
    });

    const res = await jsonReq('GET', '/api/v1/meals/feedback/my?page=abc&limit=xyz', tenantToken);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const meta = res.body.meta as {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
    expect(meta.total).toBe(1);
    expect(meta.page).toBe(1);
    expect(meta.limit).toBe(30);
    expect(meta.totalPages).toBe(1);
    expect(Number.isNaN(meta.page)).toBe(false);
    expect(Number.isNaN(meta.limit)).toBe(false);
    expect(Number.isNaN(meta.totalPages)).toBe(false);
  });

  it('GET /meals/feedback/my defaults limit to 30, caps limit at 50, and excludes archived feedback', async () => {
    const { tenantToken, tenant } = await setupTenantAndAdmin();
    const today = todayInTZ();

    await feedbackCreate({
      tenantId: tenant._id,
      date: today,
      mealType: 'lunch',
      rating: 5,
      categories: ['taste'],
    });
    await feedbackCreate({
      tenantId: tenant._id,
      date: today,
      mealType: 'dinner',
      rating: 2,
      categories: ['quantity'],
      archivedAt: new Date(),
      archivedBy: new mongoose.Types.ObjectId(),
    });

    const defaultRes = await jsonReq('GET', '/api/v1/meals/feedback/my', tenantToken);
    expect(defaultRes.status).toBe(200);
    expect((defaultRes.body.data as unknown[]).length).toBe(1);
    expect((defaultRes.body.meta as Json).limit).toBe(30);

    const cappedRes = await jsonReq('GET', '/api/v1/meals/feedback/my?limit=200', tenantToken);
    expect(cappedRes.status).toBe(200);
    expect((cappedRes.body.meta as Json).limit).toBe(50);
  });

  it('supports tenant feedback submission and admin list/update/archive', async () => {
    const { adminToken, tenantToken } = await setupTenantAndAdmin();
    const today = todayInTZ();

    const submitRes = await jsonReq('POST', '/api/v1/meals/feedback', tenantToken, {
      date: today,
      mealType: 'breakfast',
      rating: 4,
      categories: ['taste', 'service'],
      comment: 'Warm and on time',
    });
    expect(submitRes.status).toBe(201);
    const created = submitRes.body.data as Json;
    const feedbackId = String(created._id ?? created.id);

    const adminListRes = await jsonReq('GET', '/api/v1/meals/feedback', adminToken);
    expect(adminListRes.status).toBe(200);
    expect(
      (adminListRes.body.data as Json[]).some((f) => String(f._id ?? f.id) === feedbackId),
    ).toBe(true);

    const updateRes = await jsonReq('PUT', `/api/v1/meals/${feedbackId}`, adminToken, {
      status: 'acknowledged',
    });
    expect(updateRes.status).toBe(200);
    expect((updateRes.body.data as Json).status).toBe('acknowledged');

    const deleteRes = await jsonReq('DELETE', `/api/v1/meals/${feedbackId}`, adminToken);
    expect(deleteRes.status).toBe(200);
  });
});
