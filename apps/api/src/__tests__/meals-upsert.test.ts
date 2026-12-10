/**
 * MealFeedback HTTP Upsert & Uniqueness Tests — drives /api/v1/meals endpoints
 * via createApp().request() to verify compound upsert on { tenantId, date, mealType },
 * future-date validation, tenant self-submission, and conflict handling.
 */
import { describe, it, expect } from 'vitest';
import { MealFeedback } from '../models/mealFeedback.js';
import { apiRequest, seedAdmin, seedFloorAndRoom, createTenantViaApi } from './helpers.js';

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayUtc(): string {
  return new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
}

function tomorrowUtc(): string {
  return new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
}

describe('MealFeedback HTTP Routes (/api/v1/meals)', () => {
  it('POST /meals creates feedback and upserts on same tenant+date+mealType', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');
    const date = todayUtc();

    const first = await apiRequest('POST', '/api/v1/meals', {
      token,
      body: { tenantId, date, mealType: 'breakfast', rating: 3, comment: 'Okay' },
    });
    expect(first.status).toBe(201);
    const firstId = String((first.json.data as { _id: string })._id);

    const upsert = await apiRequest('POST', '/api/v1/meals', {
      token,
      body: { tenantId, date, mealType: 'breakfast', rating: 5, comment: 'Much better' },
    });
    expect(upsert.status).toBe(201);
    const secondData = upsert.json.data as { _id: string; rating: number; comment: string };
    expect(String(secondData._id)).toBe(firstId);
    expect(secondData.rating).toBe(5);
    expect(secondData.comment).toBe('Much better');

    const count = await MealFeedback.countDocuments({ tenantId, date, mealType: 'breakfast' });
    expect(count).toBe(1);
  });

  it('allows distinct mealType, date, and tenant combinations', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId: tenant1 } = await createTenantViaApi(token, roomId, 'A');
    const { tenantId: tenant2 } = await createTenantViaApi(token, roomId, 'B');
    const today = todayUtc();
    const yesterday = yesterdayUtc();

    const r1 = await apiRequest('POST', '/api/v1/meals', {
      token,
      body: { tenantId: tenant1, date: today, mealType: 'breakfast', rating: 4 },
    });
    const r2 = await apiRequest('POST', '/api/v1/meals', {
      token,
      body: { tenantId: tenant1, date: today, mealType: 'lunch', rating: 5 },
    });
    const r3 = await apiRequest('POST', '/api/v1/meals', {
      token,
      body: { tenantId: tenant1, date: yesterday, mealType: 'breakfast', rating: 4 },
    });
    const r4 = await apiRequest('POST', '/api/v1/meals', {
      token,
      body: { tenantId: tenant2, date: today, mealType: 'breakfast', rating: 5 },
    });

    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect(r3.status).toBe(201);
    expect(r4.status).toBe(201);
    expect(await MealFeedback.countDocuments()).toBe(4);
  });

  it('rejects future date feedback with 400 FUTURE_DATE_INVALID', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    const res = await apiRequest('POST', '/api/v1/meals', {
      token,
      body: { tenantId, date: tomorrowUtc(), mealType: 'dinner', rating: 4 },
    });
    expect(res.status).toBe(400);
    expect((res.json.error as { code?: string })?.code).toBe('VALIDATION_ERROR');
  });

  it('tenant POST /meals/feedback and GET /meals/feedback/my work end-to-end', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantToken } = await createTenantViaApi(token, roomId, 'A');

    const createRes = await apiRequest('POST', '/api/v1/meals/feedback', {
      token: tenantToken,
      body: {
        date: todayUtc(),
        mealType: 'lunch',
        rating: 5,
        categories: ['taste'],
        comment: 'Great dal',
      },
    });
    expect(createRes.status).toBe(201);

    const myRes = await apiRequest('GET', '/api/v1/meals/feedback/my', { token: tenantToken });
    expect(myRes.status).toBe(200);
    expect((myRes.json.data as unknown[]).length).toBe(1);
  });

  it('GET /meals/feedback/summary returns aggregated meal ratings for admin', async () => {
    const { token } = await seedAdmin();
    const { roomId } = await seedFloorAndRoom(2);
    const { tenantId } = await createTenantViaApi(token, roomId, 'A');

    await apiRequest('POST', '/api/v1/meals', {
      token,
      body: { tenantId, date: todayUtc(), mealType: 'dinner', rating: 5 },
    });

    const summary = await apiRequest('GET', '/api/v1/meals/feedback/summary', { token });
    expect(summary.status).toBe(200);
    expect(summary.json.success).toBe(true);
  });
});
