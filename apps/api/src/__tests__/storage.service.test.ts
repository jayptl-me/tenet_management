/**
 * Unit tests for storage.service.ts with mocked Cloudinary SDK & serviceAvailability.
 * Ensures zero outbound network calls to Cloudinary.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockUpload = vi.fn();
const mockDestroy = vi.fn();
const mockUrl = vi.fn();
const mockPrivateDownloadUrl = vi.fn();
const mockIsServiceAvailable = vi.fn();

vi.mock('cloudinary', () => ({
  v2: {
    config: vi.fn(),
    uploader: {
      upload: (...args: unknown[]) => mockUpload(...args),
      destroy: (...args: unknown[]) => mockDestroy(...args),
    },
    url: (...args: unknown[]) => mockUrl(...args),
    utils: {
      private_download_url: (...args: unknown[]) => mockPrivateDownloadUrl(...args),
    },
  },
}));

vi.mock('../lib/serviceAvailability.js', () => ({
  isServiceAvailable: (...args: unknown[]) => mockIsServiceAvailable(...args),
}));

import {
  uploadKycDocument,
  generatePrivateDocumentUrl,
  deleteKycDocument,
} from '../services/storage.service.js';

describe('storage.service', () => {
  beforeEach(() => {
    mockUpload.mockReset();
    mockDestroy.mockReset();
    mockUrl.mockReset();
    mockPrivateDownloadUrl.mockReset();
    mockIsServiceAvailable.mockReset();
  });

  it('uploadKycDocument throws 503 STORAGE_UNAVAILABLE when Cloudinary is not configured', async () => {
    mockIsServiceAvailable.mockReturnValue(false);
    const file = new File(['hello'], 'aadhaar.jpg', { type: 'image/jpeg' });

    await expect(uploadKycDocument('tenant-1', 'aadhaar', file)).rejects.toMatchObject({
      status: 503,
      code: 'STORAGE_UNAVAILABLE',
    });
    expect(mockUpload).not.toHaveBeenCalled();
  });

  it('uploadKycDocument uploads image as authenticated resource and PDF as raw resource', async () => {
    mockIsServiceAvailable.mockReturnValue(true);
    mockUpload.mockResolvedValue({
      secure_url: 'https://res.cloudinary.com/demo/image/authenticated/doc.jpg',
      public_id: 'tenet_pg/tenants/t1/kyc/aadhaar_123',
      format: 'jpg',
    });

    const imgFile = new File(['img-bytes'], 'id.jpg', { type: 'image/jpeg' });
    const imgRes = await uploadKycDocument('t1', 'aadhaar', imgFile, true);
    expect(imgRes.public_id).toBe('tenet_pg/tenants/t1/kyc/aadhaar_123');
    expect(mockUpload.mock.calls[0]?.[1]).toMatchObject({
      resource_type: 'image',
      type: 'authenticated',
    });

    const pdfFile = new File(['pdf-bytes'], 'id.pdf', { type: 'application/pdf' });
    await uploadKycDocument('t1', 'pan', pdfFile, true);
    expect(mockUpload.mock.calls[1]?.[1]).toMatchObject({
      resource_type: 'raw',
      type: 'authenticated',
    });
  });

  it('generatePrivateDocumentUrl signs image URLs via cloudinary.url and PDFs via private_download_url', () => {
    mockIsServiceAvailable.mockReturnValue(false);
    expect(generatePrivateDocumentUrl('pub-1', 'jpg')).toBe('');

    mockIsServiceAvailable.mockReturnValue(true);
    mockUrl.mockReturnValue('https://signed.example/img.jpg');
    mockPrivateDownloadUrl.mockReturnValue('https://signed.example/doc.pdf');

    expect(generatePrivateDocumentUrl('pub-img', 'jpg')).toBe('https://signed.example/img.jpg');
    expect(mockUrl).toHaveBeenCalledWith(
      'pub-img',
      expect.objectContaining({ type: 'authenticated', sign_url: true, secure: true }),
    );

    expect(generatePrivateDocumentUrl('pub-pdf', 'pdf')).toBe('https://signed.example/doc.pdf');
    expect(mockPrivateDownloadUrl).toHaveBeenCalledWith(
      'pub-pdf',
      'pdf',
      expect.objectContaining({ resource_type: 'raw', type: 'authenticated' }),
    );
  });

  it('deleteKycDocument calls cloudinary.uploader.destroy when configured and skips when unavailable', async () => {
    mockIsServiceAvailable.mockReturnValue(false);
    await deleteKycDocument('pub-1');
    expect(mockDestroy).not.toHaveBeenCalled();

    mockIsServiceAvailable.mockReturnValue(true);
    mockDestroy.mockResolvedValue({ result: 'ok' });
    await deleteKycDocument('pub-1', true, true);
    expect(mockDestroy).toHaveBeenCalledWith('pub-1', {
      type: 'authenticated',
      resource_type: 'raw',
    });
  });
});
