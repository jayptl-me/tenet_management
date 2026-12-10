import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';

const { mockRenderToBuffer } = vi.hoisted(() => ({
  mockRenderToBuffer: vi.fn(async () => Buffer.from('%PDF-1.4 mock')),
}));

vi.mock('@react-pdf/renderer', async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return {
    ...actual,
    default: {
      ...(typeof actual.default === 'object' && actual.default !== null ? actual.default : {}),
      renderToBuffer: mockRenderToBuffer,
    },
    renderToBuffer: mockRenderToBuffer,
  };
});
import { User } from '../models/user.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { Tenant } from '../models/tenant.js';
import { signAccessToken } from '../lib/jwt.js';
import { globalErrorHandler } from '../middleware/errorHandler.js';
import tenantRoutes from '../routes/tenants.js';
import appConfigRoutes from '../routes/appConfig.js';

function buildTestApp() {
  const app = new Hono();
  app.onError(globalErrorHandler);
  const api = new Hono().basePath('/api/v1');
  api.route('/tenants', tenantRoutes);
  api.route('/app-config', appConfigRoutes);
  app.route('/', api);
  return app;
}

const app = buildTestApp();

describe('URL validation on tenant and app-config routes', () => {
  let adminToken: string;
  let roomId: string;

  beforeEach(async () => {
    const admin = await User.create({
      name: 'Admin User',
      email: 'admin@test.com',
      phone: '+919876543210',
      passwordHash: 'Password123!',
      role: 'admin',
      isActive: true,
    });
    adminToken = await signAccessToken({
      sub: String(admin._id),
      email: admin.email,
      role: 'admin',
    });

    const floor = await Floor.create({
      floorNumber: 1,
      label: 'First Floor',
      totalRooms: 1,
      isActive: true,
    });

    const room = await Room.create({
      roomNumber: '101',
      floorId: floor._id,
      sharingType: 2,
      monthlyRent: 8000,
      isActive: true,
      beds: [
        { bedId: 'A', isOccupied: false },
        { bedId: 'B', isOccupied: false },
      ],
    });
    roomId = String(room._id);
  });

  describe('POST /api/v1/tenants', () => {
    const basePayload = () => ({
      name: 'Test Resident',
      email: 'resident@test.com',
      phone: '+919876543211',
      roomId,
      bedId: 'A',
      moveInDate: '2026-06-01T00:00:00.000Z',
      monthlyRent: 8000,
    });

    it('rejects untrusted photoUrl and aadhaarUrl inputs', async () => {
      const badUrls = [
        'http://res.cloudinary.com/demo/image/upload/v1/a.jpg',
        'https://127.0.0.1/ssrf.jpg',
        'https://169.254.169.254/latest/meta-data/',
        'file:///etc/passwd',
        'javascript:alert(1)',
        'https://evil.example.com/photo.jpg',
      ];

      for (const badUrl of badUrls) {
        const resPhoto = await app.request('/api/v1/tenants', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ ...basePayload(), photoUrl: badUrl }),
        });
        expect(resPhoto.status).toBe(400);

        const resAadhaar = await app.request('/api/v1/tenants', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ ...basePayload(), aadhaarUrl: badUrl }),
        });
        expect(resAadhaar.status).toBe(400);
      }
    });

    it('accepts trusted res.cloudinary.com HTTPS URLs', async () => {
      const res = await app.request('/api/v1/tenants', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          ...basePayload(),
          photoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/tenet/photo.jpg',
          aadhaarUrl: 'https://res.cloudinary.com/demo/image/upload/v1/tenet/aadhaar.jpg',
        }),
      });
      expect(res.status).toBe(201);
    });
  });

  describe('GET /api/v1/tenants/:id/documents/:docType and police-verification.pdf sinks', () => {
    async function createTenantWithDocs(
      documents: Record<string, unknown>,
      bedId: 'A' | 'B' = 'A',
    ) {
      const tenantUser = await User.create({
        name: 'Legacy Resident',
        email: `legacy-${Math.random().toString(36).slice(2)}@test.com`,
        phone: `+9198765${Math.floor(10000 + Math.random() * 89999)}`,
        passwordHash: 'Password123!',
        role: 'tenant',
        isActive: true,
      });

      const tenant = await Tenant.create({
        userId: tenantUser._id,
        roomId,
        bedId,
        moveInDate: new Date('2026-06-01'),
        monthlyRent: 8000,
        isActive: true,
        documents,
      });
      return String(tenant._id);
    }

    it('blocks redirect when stored photoUrl or aadhaarUrl is not a trusted Cloudinary URL', async () => {
      const tenantId = await createTenantWithDocs({
        photoUrl: 'https://127.0.0.1/internal.jpg',
        aadhaarUrl: 'https://evil.example.com/phish',
      });

      const photoRes = await app.request(
        `/api/v1/tenants/${tenantId}/documents/photo?redirect=true`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      expect(photoRes.status).toBe(400);
      expect(photoRes.headers.get('location')).toBeNull();

      const aadhaarRes = await app.request(
        `/api/v1/tenants/${tenantId}/documents/aadhaar?redirect=true`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      expect(aadhaarRes.status).toBe(400);
      expect(aadhaarRes.headers.get('location')).toBeNull();
    });

    it('returns 404 for empty legacy document URLs instead of 500', async () => {
      const tenantId = await createTenantWithDocs({
        photoUrl: '   ',
        aadhaarUrl: '',
      });

      const photoRes = await app.request(
        `/api/v1/tenants/${tenantId}/documents/photo?redirect=true`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      expect(photoRes.status).toBe(404);

      const aadhaarRes = await app.request(
        `/api/v1/tenants/${tenantId}/documents/aadhaar?redirect=true`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      expect(aadhaarRes.status).toBe(404);
    });

    it('allows redirect when stored document URL is on res.cloudinary.com', async () => {
      const trustedPhoto = 'https://res.cloudinary.com/demo/image/upload/v1/tenet/photo.jpg';
      const trustedAadhaar = 'https://res.cloudinary.com/demo/image/upload/v1/tenet/aadhaar.jpg';
      const tenantId = await createTenantWithDocs({
        photoUrl: trustedPhoto,
        aadhaarUrl: trustedAadhaar,
      });

      const photoRes = await app.request(
        `/api/v1/tenants/${tenantId}/documents/photo?redirect=true`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      expect(photoRes.status).toBe(302);
      expect(photoRes.headers.get('location')).toBe(trustedPhoto);

      const aadhaarRes = await app.request(
        `/api/v1/tenants/${tenantId}/documents/aadhaar?redirect=true`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      expect(aadhaarRes.status).toBe(302);
      expect(aadhaarRes.headers.get('location')).toBe(trustedAadhaar);
    });

    it('omits untrusted photoUrl and passes trusted photoUrl to police-verification PDF', async () => {
      mockRenderToBuffer.mockClear();
      const untrustedTenantId = await createTenantWithDocs({
        photoUrl: 'http://127.0.0.1:1/unreachable-ssrf.jpg',
      });

      const untrustedRes = await app.request(
        `/api/v1/tenants/${untrustedTenantId}/police-verification.pdf`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      expect(untrustedRes.status).toBe(200);
      expect(untrustedRes.headers.get('content-type')).toBe('application/pdf');
      expect(mockRenderToBuffer).toHaveBeenCalledTimes(1);
      const untrustedElement = mockRenderToBuffer.mock.calls[0]?.[0] as {
        props?: { tenant?: { photoUrl?: string } };
      };
      expect(untrustedElement?.props?.tenant?.photoUrl).toBeUndefined();

      mockRenderToBuffer.mockClear();
      const trustedPhoto = 'https://res.cloudinary.com/demo/image/upload/v1/tenet/photo.jpg';
      const trustedTenantId = await createTenantWithDocs(
        {
          photoUrl: trustedPhoto,
        },
        'B',
      );

      const trustedRes = await app.request(
        `/api/v1/tenants/${trustedTenantId}/police-verification.pdf`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
        },
      );
      expect(trustedRes.status).toBe(200);
      expect(mockRenderToBuffer).toHaveBeenCalledTimes(1);
      const trustedElement = mockRenderToBuffer.mock.calls[0]?.[0] as {
        props?: { tenant?: { photoUrl?: string } };
      };
      expect(trustedElement?.props?.tenant?.photoUrl).toBe(trustedPhoto);
    });
  });

  describe('PUT /api/v1/app-config', () => {
    it('accepts valid Google Maps embed URL, public HTTPS social links, and empty strings', async () => {
      const res = await app.request('/api/v1/app-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          googleMapsEmbedUrl: 'https://www.google.com/maps/embed?pb=!1m18!1m12',
          socialLinks: {
            facebook: 'https://www.facebook.com/tenetpg',
            instagram: 'https://www.instagram.com/tenetpg',
            whatsapp: 'https://wa.me/919876543210',
            youtube: '',
          },
        }),
      });
      expect(res.status).toBe(200);
    });

    it('rejects untrusted googleMapsEmbedUrl values', async () => {
      const badEmbeds = [
        'http://www.google.com/maps/embed?pb=123',
        'https://evil.example.com/maps/embed?pb=123',
        'https://www.google.com/search?q=maps',
        'javascript:alert(1)',
        'https://127.0.0.1/maps/embed',
      ];

      for (const googleMapsEmbedUrl of badEmbeds) {
        const res = await app.request('/api/v1/app-config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ googleMapsEmbedUrl }),
        });
        expect(res.status).toBe(400);
      }
    });

    it('rejects non-HTTPS or internal socialLinks values', async () => {
      const badSocialUrls = [
        'http://instagram.com/tenetpg',
        'javascript:alert(1)',
        'file:///etc/passwd',
        'https://127.0.0.1/profile',
        'https://169.254.169.254/latest/meta-data/',
        'https://localhost/profile',
      ];

      for (const badUrl of badSocialUrls) {
        const res = await app.request('/api/v1/app-config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ socialLinks: { instagram: badUrl } }),
        });
        expect(res.status).toBe(400);
      }
    });
  });
});
