import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockIsServiceAvailable = vi.hoisted(() => vi.fn<(serviceName: string) => boolean>());
const mockGeneratePrivateDocumentUrl = vi.hoisted(() =>
  vi.fn<(publicId: string, format?: string, expiresInSeconds?: number) => string | null>(),
);

vi.mock('../lib/serviceAvailability.js', () => ({
  isServiceAvailable: mockIsServiceAvailable,
}));

vi.mock('../services/storage.service.js', () => ({
  generatePrivateDocumentUrl: mockGeneratePrivateDocumentUrl,
}));

import {
  PRIVATE_PHOTO_TTL_SECONDS,
  identityAccess,
  photoAccess,
  publicIdFromUrl,
  redactTenantPhoto,
  type PhotoFields,
} from '../lib/tenant-documents.js';

describe('tenant-documents access, parsing, and redaction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsServiceAvailable.mockReturnValue(true);
    mockGeneratePrivateDocumentUrl.mockReturnValue(
      'https://res.cloudinary.com/demo/image/authenticated/s--sig--/pg/photos/t1.jpg',
    );
  });

  describe('photoAccess', () => {
    it('returns state "none" when no photo fields exist', () => {
      expect(photoAccess(undefined)).toEqual({
        available: false,
        state: 'none',
        reuploadRequired: false,
      });
      expect(photoAccess(null)).toEqual({
        available: false,
        state: 'none',
        reuploadRequired: false,
      });
      expect(photoAccess({})).toEqual({
        available: false,
        state: 'none',
        reuploadRequired: false,
      });
    });

    it('returns state "private" with a signed URL for private authenticated photos', () => {
      const result = photoAccess({
        photoPrivate: true,
        photoPublicId: 'pg/photos/tenant-1',
        photoFormat: 'png',
      });

      expect(mockIsServiceAvailable).toHaveBeenCalledWith('cloudinary');
      expect(mockGeneratePrivateDocumentUrl).toHaveBeenCalledWith(
        'pg/photos/tenant-1',
        'png',
        PRIVATE_PHOTO_TTL_SECONDS,
      );
      expect(result).toEqual({
        available: true,
        state: 'private',
        signedUrl: 'https://res.cloudinary.com/demo/image/authenticated/s--sig--/pg/photos/t1.jpg',
        reuploadRequired: false,
      });
    });

    it('defaults photoFormat to "jpg" when signing a private photo without photoFormat', () => {
      photoAccess({
        photoPrivate: true,
        photoPublicId: 'pg/photos/tenant-2',
      });

      expect(mockGeneratePrivateDocumentUrl).toHaveBeenCalledWith(
        'pg/photos/tenant-2',
        'jpg',
        PRIVATE_PHOTO_TTL_SECONDS,
      );
    });

    it('returns state "signing-unavailable" when Cloudinary service is unavailable', () => {
      mockIsServiceAvailable.mockReturnValue(false);

      const result = photoAccess({
        photoPrivate: true,
        photoPublicId: 'pg/photos/tenant-1',
      });

      expect(mockGeneratePrivateDocumentUrl).not.toHaveBeenCalled();
      expect(result).toEqual({
        available: true,
        state: 'signing-unavailable',
        reuploadRequired: false,
      });
      expect(result.signedUrl).toBeUndefined();
    });

    it('returns state "signing-unavailable" when signer returns null', () => {
      mockGeneratePrivateDocumentUrl.mockReturnValue(null);

      const result = photoAccess({
        photoPrivate: true,
        photoPublicId: 'pg/photos/tenant-1',
      });

      expect(result).toEqual({
        available: true,
        state: 'signing-unavailable',
        reuploadRequired: false,
      });
      expect(result.signedUrl).toBeUndefined();
    });

    it('returns state "legacy-public" when a public URL or non-private publicId is stored', () => {
      expect(
        photoAccess({
          photoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/old-photo.jpg',
        }),
      ).toEqual({
        available: true,
        state: 'legacy-public',
        reuploadRequired: true,
      });

      expect(
        photoAccess({
          photoPrivate: false,
          photoPublicId: 'pg/photos/legacy',
        }),
      ).toEqual({
        available: true,
        state: 'legacy-public',
        reuploadRequired: true,
      });
    });
  });

  describe('identityAccess', () => {
    it('reports available when idPublicId or aadhaarPublicId is present', () => {
      expect(identityAccess({ idPublicId: 'pg/kyc/id-1' })).toEqual({
        available: true,
        reuploadRequired: false,
      });
      expect(identityAccess({ aadhaarPublicId: 'pg/kyc/aadhaar-1' })).toEqual({
        available: true,
        reuploadRequired: false,
      });
    });

    it('reports reuploadRequired when only legacy idUrl or aadhaarUrl is stored', () => {
      expect(
        identityAccess({ idUrl: 'https://res.cloudinary.com/demo/image/upload/id.jpg' }),
      ).toEqual({
        available: false,
        reuploadRequired: true,
      });
      expect(
        identityAccess({ aadhaarUrl: 'https://res.cloudinary.com/demo/image/upload/aadhaar.jpg' }),
      ).toEqual({
        available: false,
        reuploadRequired: true,
      });
    });

    it('reports neither available nor reuploadRequired when no identity document exists', () => {
      expect(identityAccess(undefined)).toEqual({ available: false, reuploadRequired: false });
      expect(identityAccess(null)).toEqual({ available: false, reuploadRequired: false });
      expect(identityAccess({})).toEqual({ available: false, reuploadRequired: false });
    });
  });

  describe('publicIdFromUrl', () => {
    it('extracts publicId from valid Cloudinary upload URLs with and without version segments', () => {
      expect(
        publicIdFromUrl(
          'https://res.cloudinary.com/demo/image/upload/v1712345678/pg/photos/t1.jpg',
        ),
      ).toBe('pg/photos/t1');
      expect(publicIdFromUrl('https://cloudinary.com/demo/image/upload/folder/pic.png')).toBe(
        'folder/pic',
      );
      expect(
        publicIdFromUrl('https://res.cloudinary.com/demo/image/upload/v42/my%20folder/photo.webp'),
      ).toBe('my folder/photo');
    });

    it('rejects hostname spoofing such as evilcloudinary.com', () => {
      expect(
        publicIdFromUrl('https://evilcloudinary.com/demo/image/upload/v1712345678/pg/t1.jpg'),
      ).toBeNull();
      expect(
        publicIdFromUrl(
          'https://res.cloudinary.com.attacker.com/demo/image/upload/v1712345678/pg/t1.jpg',
        ),
      ).toBeNull();
      expect(publicIdFromUrl('https://example.com/demo/image/upload/v1/pg/t1.jpg')).toBeNull();
    });

    it('returns null for non-upload paths, empty public IDs, and malformed URLs', () => {
      expect(
        publicIdFromUrl('https://res.cloudinary.com/demo/image/authenticated/v1/pg/t1.jpg'),
      ).toBeNull();
      expect(publicIdFromUrl('https://res.cloudinary.com/demo/image/upload/')).toBeNull();
      expect(publicIdFromUrl('https://res.cloudinary.com/demo/image/upload/v1234/')).toBeNull();
      expect(publicIdFromUrl('not-a-valid-url')).toBeNull();
    });
  });

  describe('redactTenantPhoto', () => {
    it('returns null, undefined, or tenants without documents untouched', () => {
      expect(redactTenantPhoto(null)).toBeNull();
      expect(redactTenantPhoto(undefined)).toBeUndefined();

      const withoutDocs = { _id: 't-1', name: 'Asha' };
      expect(redactTenantPhoto(withoutDocs)).toBe(withoutDocs);
    });

    it('replaces private photoUrl with signed link, strips sensitive fields, and does not mutate input', () => {
      const originalDocs: PhotoFields = {
        photoUrl: 'https://res.cloudinary.com/demo/image/authenticated/raw.jpg',
        photoPublicId: 'pg/photos/t1',
        photoPrivate: true,
        photoFormat: 'jpg',
        idUrl: 'https://res.cloudinary.com/demo/image/upload/legacy-id.jpg',
        aadhaarUrl: 'https://res.cloudinary.com/demo/image/upload/legacy-aadhaar.jpg',
        idPublicId: 'pg/kyc/id-1',
        aadhaarPublicId: 'pg/kyc/aadhaar-1',
        consentGiven: true,
      };
      const tenant = {
        _id: 'tenant-1',
        bedId: 'A',
        documents: originalDocs,
      };

      const redacted = redactTenantPhoto(tenant) as {
        _id: string;
        bedId: string;
        documents: Record<string, unknown>;
      };

      expect(redacted).not.toBe(tenant);
      expect(redacted.documents).not.toBe(originalDocs);
      expect(redacted._id).toBe('tenant-1');
      expect(redacted.bedId).toBe('A');
      expect(redacted.documents).toEqual({
        photoPrivate: true,
        consentGiven: true,
        photoUrl: 'https://res.cloudinary.com/demo/image/authenticated/s--sig--/pg/photos/t1.jpg',
        photoAvailable: true,
        photoReuploadRequired: false,
        idAvailable: true,
        idReuploadRequired: false,
      });

      // Verify stripped fields are absent
      expect(redacted.documents).not.toHaveProperty('photoPublicId');
      expect(redacted.documents).not.toHaveProperty('photoFormat');
      expect(redacted.documents).not.toHaveProperty('idUrl');
      expect(redacted.documents).not.toHaveProperty('aadhaarUrl');
      expect(redacted.documents).not.toHaveProperty('idPublicId');
      expect(redacted.documents).not.toHaveProperty('aadhaarPublicId');

      // Verify original input object was not mutated
      expect(tenant.documents.photoUrl).toBe(
        'https://res.cloudinary.com/demo/image/authenticated/raw.jpg',
      );
      expect(tenant.documents.photoPublicId).toBe('pg/photos/t1');
      expect(tenant.documents.idUrl).toBe(
        'https://res.cloudinary.com/demo/image/upload/legacy-id.jpg',
      );
      expect(tenant.documents.idPublicId).toBe('pg/kyc/id-1');
    });

    it('drops legacy public photoUrl and flags reuploadRequired for legacy photo and identity docs', () => {
      const tenant = {
        _id: 'tenant-2',
        documents: {
          photoUrl: 'https://res.cloudinary.com/demo/image/upload/v1/public-photo.jpg',
          aadhaarUrl: 'https://res.cloudinary.com/demo/image/upload/v1/public-aadhaar.jpg',
        },
      };

      const redacted = redactTenantPhoto(tenant) as { documents: Record<string, unknown> };

      expect(redacted.documents.photoUrl).toBeUndefined();
      expect(redacted.documents.photoAvailable).toBe(true);
      expect(redacted.documents.photoReuploadRequired).toBe(true);
      expect(redacted.documents.idAvailable).toBe(false);
      expect(redacted.documents.idReuploadRequired).toBe(true);
      expect(redacted.documents).not.toHaveProperty('aadhaarUrl');
      expect(tenant.documents.photoUrl).toBe(
        'https://res.cloudinary.com/demo/image/upload/v1/public-photo.jpg',
      );
    });
  });
});
