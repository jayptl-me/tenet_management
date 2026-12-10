/**
 * Authentication active-status and token-version revocation tests.
 * Drives real Hono routes (/auth, /guardians, /tenants, /sse) against MongoDB.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import crypto from 'node:crypto';
import { SignJWT } from 'jose';
import { User } from '../models/user.js';
import { AppConfig } from '../models/appConfig.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { Guardian } from '../models/guardian.js';
import { env } from '../lib/env.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';

import authRoutes from '../routes/auth.js';
import guardianRoutes from '../routes/guardians.js';
import tenantRoutes from '../routes/tenants.js';
import sseRoutes from '../routes/sse.js';

type Json = Record<string, unknown>;
type AnyDoc = Record<string, unknown>;

const floorCreate = Floor.create.bind(Floor) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const roomCreate = Room.create.bind(Room) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const userCreate = User.create.bind(User) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const tenantCreate = Tenant.create.bind(Tenant) as unknown as (doc: AnyDoc) => Promise<AnyDoc>;
const guardianCreate = Guardian.create.bind(Guardian) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;
const configCreate = AppConfig.create.bind(AppConfig) as unknown as (
  doc: AnyDoc,
) => Promise<AnyDoc>;

let phoneSeq = 10000000;
function nextPhone(): string {
  phoneSeq += 1;
  return `+9198${String(phoneSeq).slice(-8)}`;
}

function buildApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/auth', authRoutes);
  api.route('/guardians', guardianRoutes);
  api.route('/tenants', tenantRoutes);
  api.route('/sse', sseRoutes);
  app.route('/', api);
  return app;
}

const app = buildApp();

async function ensureAppConfig() {
  const existing = await AppConfig.findOne().lean();
  if (existing) return existing;
  return configCreate({
    pgName: 'Test PG Auth',
    address: {
      line1: '1 Test St',
      city: 'Pune',
      state: 'MH',
      pincode: '411001',
    },
    phone: '+919876543210',
    email: 'pg@example.com',
    roomPricing: { sharing2: 8000, sharing3: 6500, sharing4: 5000 },
    features: {
      noticeBoardEnabled: true,
      visitorManagementEnabled: true,
      guardianPortalEnabled: true,
      attendanceEnabled: true,
      laundryEnabled: true,
      messFeedbackEnabled: true,
    },
  });
}

async function login(email: string, password: string) {
  const res = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = (await res.json()) as {
    success: boolean;
    data?: { accessToken: string; refreshToken: string; user: Json };
    error?: { code: string; message: string };
  };
  return { status: res.status, body };
}

async function refresh(refreshToken: string) {
  const res = await app.request('/api/v1/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  const body = (await res.json()) as {
    success: boolean;
    data?: { accessToken: string; refreshToken: string };
    error?: { code: string; message: string };
  };
  return { status: res.status, body };
}

async function getMe(accessToken: string) {
  const res = await app.request('/api/v1/auth/me', {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const body = (await res.json()) as {
    success: boolean;
    data?: Json;
    error?: { code: string; message: string };
  };
  return { status: res.status, body };
}

async function createAdmin() {
  const email = `admin-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`;
  const password = 'AdminPassword123!';
  const admin = await userCreate({
    name: 'Test Admin',
    email,
    phone: nextPhone(),
    passwordHash: password,
    role: 'admin',
    isActive: true,
  });
  const loginRes = await login(email, password);
  expect(loginRes.status).toBe(200);
  return {
    admin,
    email,
    password,
    accessToken: loginRes.body.data!.accessToken,
    refreshToken: loginRes.body.data!.refreshToken,
  };
}

async function createTenantWithGuardian() {
  const floor = await floorCreate({
    label: `Floor-${Date.now()}`,
    floorNumber: Math.floor(Math.random() * 1000) + 1,
    totalRooms: 4,
    isActive: true,
  });

  const tenantPassword = 'TenantPassword123!';
  const tenantEmail = `tenant-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`;
  const tenantUser = await userCreate({
    name: 'Test Tenant',
    email: tenantEmail,
    phone: nextPhone(),
    passwordHash: tenantPassword,
    role: 'tenant',
    isActive: true,
  });

  const room = await roomCreate({
    roomNumber: `R-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    floor: floor._id,
    floorId: floor._id,
    sharingType: 2,
    monthlyRent: 8000,
    isActive: true,
    beds: [
      { bedId: 'A', label: 'Bed A', isOccupied: false, tenantId: null },
      { bedId: 'B', label: 'Bed B', isOccupied: false, tenantId: null },
    ],
    occupancyCount: 0,
  });

  const tenant = await tenantCreate({
    userId: tenantUser._id,
    roomId: room._id,
    bedId: 'A',
    monthlyRent: 8000,
    securityDeposit: 8000,
    moveInDate: new Date(),
    isActive: true,
  });

  await Room.findByIdAndUpdate(room._id, {
    $set: {
      beds: [
        { bedId: 'A', label: 'Bed A', isOccupied: true, tenantId: tenant._id },
        { bedId: 'B', label: 'Bed B', isOccupied: false, tenantId: null },
      ],
      occupancyCount: 1,
    },
  });

  const guardianPassword = 'GuardianPassword123!';
  const guardianEmail = `guardian-${Date.now()}-${Math.random().toString(36).slice(2)}@test.com`;
  const guardianUser = await userCreate({
    name: 'Test Guardian',
    email: guardianEmail,
    phone: nextPhone(),
    passwordHash: guardianPassword,
    role: 'guardian',
    isActive: true,
  });

  const guardian = await guardianCreate({
    userId: guardianUser._id,
    tenantId: tenant._id,
    name: 'Test Guardian',
    phone: String(guardianUser.phone),
    email: guardianEmail,
    relation: 'father',
    isActive: true,
  });

  const tenantLogin = await login(tenantEmail, tenantPassword);
  expect(tenantLogin.status).toBe(200);
  const guardianLogin = await login(guardianEmail, guardianPassword);
  expect(guardianLogin.status).toBe(200);

  return {
    floor,
    room,
    tenant,
    tenantUser,
    tenantEmail,
    tenantPassword,
    tenantAccessToken: tenantLogin.body.data!.accessToken,
    tenantRefreshToken: tenantLogin.body.data!.refreshToken,
    guardian,
    guardianUser,
    guardianEmail,
    guardianPassword,
    guardianAccessToken: guardianLogin.body.data!.accessToken,
    guardianRefreshToken: guardianLogin.body.data!.refreshToken,
  };
}

describe('Auth active status and tokenVersion revocation', () => {
  beforeEach(async () => {
    await ensureAppConfig();
  });

  it('DELETE /api/v1/guardians/:id immediately invalidates guardian access and refresh tokens', async () => {
    const { accessToken: adminToken } = await createAdmin();
    const { guardian, guardianUser, guardianAccessToken, guardianRefreshToken } =
      await createTenantWithGuardian();

    const beforeMe = await getMe(guardianAccessToken);
    expect(beforeMe.status).toBe(200);
    expect(beforeMe.body.data?.tokenVersion).toBeUndefined();

    const delRes = await app.request(`/api/v1/guardians/${String(guardian._id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delRes.status).toBe(200);

    const afterMe = await getMe(guardianAccessToken);
    expect(afterMe.status).toBe(401);
    expect(afterMe.body.error?.code).toBe('UNAUTHORIZED');

    const afterRefresh = await refresh(guardianRefreshToken);
    expect(afterRefresh.status).toBe(401);

    const updatedUser = await User.findById(guardianUser._id).lean();
    expect(updatedUser?.isActive).toBe(false);
    expect(updatedUser?.tokenVersion).toBe(1);
  });

  it('PUT /api/v1/guardians/:id (isActive: false) revokes tokens and keeps old tokens invalid after reactivation', async () => {
    const { accessToken: adminToken } = await createAdmin();
    const { guardian, guardianEmail, guardianPassword, guardianAccessToken, guardianRefreshToken } =
      await createTenantWithGuardian();

    expect((await getMe(guardianAccessToken)).status).toBe(200);

    // Deactivate via PUT
    const deactivateRes = await app.request(`/api/v1/guardians/${String(guardian._id)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ isActive: false }),
    });
    expect(deactivateRes.status).toBe(200);

    expect((await getMe(guardianAccessToken)).status).toBe(401);
    expect((await refresh(guardianRefreshToken)).status).toBe(401);

    // Reactivate via PUT
    const reactivateRes = await app.request(`/api/v1/guardians/${String(guardian._id)}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ isActive: true }),
    });
    expect(reactivateRes.status).toBe(200);

    // Pre-deactivation tokens must remain invalid even after reactivation
    expect((await getMe(guardianAccessToken)).status).toBe(401);
    expect((await refresh(guardianRefreshToken)).status).toBe(401);

    // Fresh login succeeds with new tokenVersion
    const freshLogin = await login(guardianEmail, guardianPassword);
    expect(freshLogin.status).toBe(200);
    expect((await getMe(freshLogin.body.data!.accessToken)).status).toBe(200);
  });

  it('POST /api/v1/tenants/:id/checkout immediately revokes tenant and linked guardian tokens', async () => {
    const { accessToken: adminToken } = await createAdmin();
    const {
      tenant,
      tenantUser,
      tenantAccessToken,
      tenantRefreshToken,
      guardianUser,
      guardianAccessToken,
      guardianRefreshToken,
    } = await createTenantWithGuardian();

    expect((await getMe(tenantAccessToken)).status).toBe(200);
    expect((await getMe(guardianAccessToken)).status).toBe(200);

    const checkoutRes = await app.request(`/api/v1/tenants/${String(tenant._id)}/checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(checkoutRes.status).toBe(200);

    expect((await getMe(tenantAccessToken)).status).toBe(401);
    expect((await getMe(guardianAccessToken)).status).toBe(401);
    expect((await refresh(tenantRefreshToken)).status).toBe(401);
    expect((await refresh(guardianRefreshToken)).status).toBe(401);

    // Verify tokenVersion incremented and refresh tokens stay revoked even if reactivated
    await User.findByIdAndUpdate(tenantUser._id, { isActive: true });
    await User.findByIdAndUpdate(guardianUser._id, { isActive: true });

    expect((await getMe(tenantAccessToken)).status).toBe(401);
    expect((await getMe(guardianAccessToken)).status).toBe(401);
    expect((await refresh(tenantRefreshToken)).status).toBe(401);
    expect((await refresh(guardianRefreshToken)).status).toBe(401);
  });

  it('DELETE /api/v1/tenants/:id immediately revokes tenant and linked guardian tokens', async () => {
    const { accessToken: adminToken } = await createAdmin();
    const {
      tenant,
      tenantUser,
      tenantAccessToken,
      tenantRefreshToken,
      guardianUser,
      guardianAccessToken,
      guardianRefreshToken,
    } = await createTenantWithGuardian();

    expect((await getMe(tenantAccessToken)).status).toBe(200);
    expect((await getMe(guardianAccessToken)).status).toBe(200);

    const deleteRes = await app.request(`/api/v1/tenants/${String(tenant._id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(deleteRes.status).toBe(200);

    expect((await getMe(tenantAccessToken)).status).toBe(401);
    expect((await getMe(guardianAccessToken)).status).toBe(401);
    expect((await refresh(tenantRefreshToken)).status).toBe(401);
    expect((await refresh(guardianRefreshToken)).status).toBe(401);

    const tUserDoc = await User.findById(tenantUser._id).lean();
    const gUserDoc = await User.findById(guardianUser._id).lean();
    expect(tUserDoc?.tokenVersion).toBe(1);
    expect(gUserDoc?.tokenVersion).toBe(1);
  });

  it('POST /api/v1/auth/logout invalidates active access and refresh tokens', async () => {
    const { accessToken, refreshToken } = await createAdmin();
    expect((await getMe(accessToken)).status).toBe(200);

    const logoutRes = await app.request('/api/v1/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(logoutRes.status).toBe(200);

    expect((await getMe(accessToken)).status).toBe(401);
    expect((await refresh(refreshToken)).status).toBe(401);
  });

  it('PUT /api/v1/auth/password invalidates active access and refresh tokens', async () => {
    const { accessToken, refreshToken, password } = await createAdmin();
    expect((await getMe(accessToken)).status).toBe(200);

    const changeRes = await app.request('/api/v1/auth/password', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        currentPassword: password,
        newPassword: 'NewStrongPassword123!',
      }),
    });
    expect(changeRes.status).toBe(200);

    expect((await getMe(accessToken)).status).toBe(401);
    expect((await refresh(refreshToken)).status).toBe(401);
  });

  it('POST /api/v1/auth/reset-password invalidates active access and refresh tokens', async () => {
    const { admin, accessToken, refreshToken } = await createAdmin();
    expect((await getMe(accessToken)).status).toBe(200);

    const rawResetToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawResetToken).digest('hex');
    await User.findByIdAndUpdate(admin._id, {
      passwordResetToken: tokenHash,
      passwordResetExpires: new Date(Date.now() + 60 * 60 * 1000),
    });

    const resetRes = await app.request('/api/v1/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: rawResetToken,
        password: 'ResetStrongPassword123!',
      }),
    });
    expect(resetRes.status).toBe(200);

    expect((await getMe(accessToken)).status).toBe(401);
    expect((await refresh(refreshToken)).status).toBe(401);
  });

  it('POST /api/v1/auth/refresh checks user.isActive before rotating the refresh token', async () => {
    const { admin, refreshToken } = await createAdmin();

    // Flip isActive directly without revoking tokenStore entry
    await User.findByIdAndUpdate(admin._id, { isActive: false });

    const inactiveRefresh = await refresh(refreshToken);
    expect(inactiveRefresh.status).toBe(401);
    expect(inactiveRefresh.body.error?.code).toBe('USER_NOT_FOUND');

    // Re-activate without modifying tokenStore: original refresh token must still be unrotated
    await User.findByIdAndUpdate(admin._id, { isActive: true });

    const activeRefresh = await refresh(refreshToken);
    expect(activeRefresh.status).toBe(200);
    expect(activeRefresh.body.data?.accessToken).toBeTruthy();
  });

  it('sseAuthGuard rejects deactivated admin and stale tokenVersion with 401 UNAUTHORIZED', async () => {
    const { admin, accessToken } = await createAdmin();

    // Deactivate admin
    await User.findByIdAndUpdate(admin._id, { isActive: false });
    const deactivatedRes = await app.request('/api/v1/sse/admin', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(deactivatedRes.status).toBe(401);
    const deactivatedJson = (await deactivatedRes.json()) as { error: { code: string } };
    expect(deactivatedJson.error.code).toBe('UNAUTHORIZED');

    // Reactivate admin but bump tokenVersion
    await User.findByIdAndUpdate(admin._id, { isActive: true, $inc: { tokenVersion: 1 } });
    const staleVersionRes = await app.request(`/api/v1/sse/admin?token=${accessToken}`);
    expect(staleVersionRes.status).toBe(401);
    const staleJson = (await staleVersionRes.json()) as { error: { code: string } };
    expect(staleJson.error.code).toBe('UNAUTHORIZED');
  });

  it('treats legacy tokens without tv claim as version 0 and rejects them once tokenVersion increments', async () => {
    const { admin } = await createAdmin();
    const accessSecret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
    const legacyToken = await new SignJWT({ sub: String(admin._id), role: 'admin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('15 minutes')
      .sign(accessSecret);

    // Accepted while tokenVersion is 0
    expect((await getMe(legacyToken)).status).toBe(200);

    // Rejected once tokenVersion is incremented
    await User.findByIdAndUpdate(admin._id, { $inc: { tokenVersion: 1 } });
    expect((await getMe(legacyToken)).status).toBe(401);

    // New token with tv: 1 is accepted
    const v1Token = await signAccessToken({ sub: String(admin._id), role: 'admin', tv: 1 });
    expect((await getMe(v1Token)).status).toBe(200);
  });
});
