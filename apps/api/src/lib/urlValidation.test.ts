import { describe, it, expect } from 'vitest';
import {
  googleMapsEmbedUrlSchema,
  isGoogleMapsEmbedUrl,
  isPublicHttpsUrl,
  isTrustedCloudinaryDocumentUrl,
  isTrustedMediaUrl,
  optionalGoogleMapsEmbedUrlSchema,
  optionalPublicHttpsUrlSchema,
  optionalTrustedMediaUrlSchema,
  parseSafeHttpsUrl,
  publicHttpsUrlSchema,
  trustedMediaUrlSchema,
} from './urlValidation.js';

describe('urlValidation', () => {
  describe('parseSafeHttpsUrl / isPublicHttpsUrl', () => {
    it('accepts valid public HTTPS URLs', () => {
      const validUrls = [
        'https://instagram.com/tenetpg',
        'https://www.facebook.com/tenetpg?ref=page',
        'https://wa.me/919876543210',
        'https://www.youtube.com/@tenetpg',
        'https://res.cloudinary.com/demo/image/upload/v1/sample.jpg',
        'https://www.google.com/maps/embed?pb=!1m18!1m12',
      ];

      for (const url of validUrls) {
        expect(isPublicHttpsUrl(url)).toBe(true);
        expect(parseSafeHttpsUrl(url)).not.toBeNull();
      }
    });

    it('rejects non-HTTPS schemes', () => {
      const invalidSchemes = [
        'http://instagram.com/tenetpg',
        'http://res.cloudinary.com/demo/image/upload/v1/sample.jpg',
        'javascript:alert(1)',
        'JAVASCRIPT:alert(1)',
        'file:///etc/passwd',
        'data:text/html,<script>alert(1)</script>',
        'ftp://example.com/file',
        'blob:https://example.com/123',
      ];

      for (const url of invalidSchemes) {
        expect(isPublicHttpsUrl(url)).toBe(false);
        expect(parseSafeHttpsUrl(url)).toBeNull();
      }
    });

    it('rejects userinfo credentials in URLs', () => {
      expect(isPublicHttpsUrl('https://user:pass@instagram.com/profile')).toBe(false);
      expect(isPublicHttpsUrl('https://user@res.cloudinary.com/demo/a.jpg')).toBe(false);
      expect(isPublicHttpsUrl('https://:pass@www.google.com/maps/embed')).toBe(false);
    });

    it('rejects IP literals, loopback, link-local, and internal hosts', () => {
      const blockedHosts = [
        'https://127.0.0.1/secret',
        'https://127.0.0.1:8080/secret',
        'https://0x7f000001/secret',
        'https://2130706433/secret',
        'https://169.254.169.254/latest/meta-data/',
        'https://10.0.0.1/internal',
        'https://192.168.1.1/router',
        'https://0.0.0.0/',
        'https://[::1]/secret',
        'https://[::ffff:127.0.0.1]/secret',
        'https://[fe80::1]/link-local',
        'https://localhost/admin',
        'https://localhost./admin',
        'https://app.localhost/admin',
        'https://service.local/api',
        'https://metadata.google.internal/computeMetadata/v1/',
        'https://intranet/secret',
      ];

      for (const url of blockedHosts) {
        expect(isPublicHttpsUrl(url)).toBe(false);
      }
    });

    it('rejects malformed URLs and control characters', () => {
      expect(isPublicHttpsUrl('')).toBe(false);
      expect(isPublicHttpsUrl('   ')).toBe(false);
      expect(isPublicHttpsUrl('not-a-url')).toBe(false);
      expect(isPublicHttpsUrl('https://example.com/\nnewline')).toBe(false);
      expect(isPublicHttpsUrl('https://example.com/\r\nheader')).toBe(false);
    });
  });

  describe('isTrustedMediaUrl / isTrustedCloudinaryDocumentUrl', () => {
    it('accepts valid Cloudinary res.cloudinary.com HTTPS URLs', () => {
      expect(
        isTrustedMediaUrl('https://res.cloudinary.com/demo/image/upload/v123/tenet_pg/photo.jpg'),
      ).toBe(true);
      expect(
        isTrustedMediaUrl(
          'https://res.cloudinary.com/demo/image/authenticated/s--abc--/v1/kyc/id.jpg',
        ),
      ).toBe(true);
    });

    it('rejects non-allowlisted hosts, non-standard ports, and api.cloudinary.com for media ingestion', () => {
      expect(isTrustedMediaUrl('https://evil.com/image.jpg')).toBe(false);
      expect(isTrustedMediaUrl('https://res.cloudinary.com.evil.com/a.jpg')).toBe(false);
      expect(isTrustedMediaUrl('https://sub.res.cloudinary.com/a.jpg')).toBe(false);
      expect(isTrustedMediaUrl('https://res.cloudinary.com:8443/a.jpg')).toBe(false);
      expect(isTrustedMediaUrl('http://res.cloudinary.com/demo/a.jpg')).toBe(false);
      expect(isTrustedMediaUrl('https://127.0.0.1/a.jpg')).toBe(false);
      expect(
        isTrustedMediaUrl('https://api.cloudinary.com/v1_1/demo/raw/download?signature=abc'),
      ).toBe(false);
    });

    it('allows api.cloudinary.com for signed raw document downloads', () => {
      expect(
        isTrustedCloudinaryDocumentUrl(
          'https://api.cloudinary.com/v1_1/demo/raw/download?signature=abc',
        ),
      ).toBe(true);
      expect(
        isTrustedCloudinaryDocumentUrl(
          'https://res.cloudinary.com/demo/image/authenticated/s--abc--/v1/kyc/id.jpg',
        ),
      ).toBe(true);
      expect(isTrustedCloudinaryDocumentUrl('https://evil.com/raw/download')).toBe(false);
      expect(
        isTrustedCloudinaryDocumentUrl('http://api.cloudinary.com/v1_1/demo/raw/download'),
      ).toBe(false);
    });
  });

  describe('isGoogleMapsEmbedUrl', () => {
    it('accepts valid Google Maps embed URLs', () => {
      expect(isGoogleMapsEmbedUrl('https://www.google.com/maps/embed?pb=!1m18!1m12!1m3')).toBe(
        true,
      );
      expect(
        isGoogleMapsEmbedUrl('https://www.google.com/maps/embed/v1/place?key=test&q=Bengaluru'),
      ).toBe(true);
    });

    it('rejects non-embed paths, non-Google hosts, HTTP, and traversal tricks', () => {
      const invalidEmbeds = [
        'http://www.google.com/maps/embed?pb=123',
        'https://www.google.com/maps',
        'https://www.google.com/maps/embed-evil',
        'https://www.google.com/maps/embed/../search?q=test',
        'https://www.google.com:8443/maps/embed?pb=123',
        'https://google.com/maps/embed?pb=123',
        'https://evil.com/maps/embed?pb=123',
        'https://www.google.com.evil.com/maps/embed?pb=123',
        'javascript:alert(1)',
        'https://127.0.0.1/maps/embed',
        'https://user:pass@www.google.com/maps/embed?pb=123',
      ];

      for (const url of invalidEmbeds) {
        expect(isGoogleMapsEmbedUrl(url)).toBe(false);
      }
    });
  });

  describe('Zod schemas', () => {
    it('treats empty or whitespace strings as undefined for optional schemas', () => {
      expect(optionalTrustedMediaUrlSchema.parse('')).toBeUndefined();
      expect(optionalTrustedMediaUrlSchema.parse('   ')).toBeUndefined();
      expect(optionalTrustedMediaUrlSchema.parse(undefined)).toBeUndefined();

      expect(optionalGoogleMapsEmbedUrlSchema.parse('')).toBeUndefined();
      expect(optionalGoogleMapsEmbedUrlSchema.parse('   ')).toBeUndefined();

      expect(optionalPublicHttpsUrlSchema.parse('')).toBeUndefined();
      expect(optionalPublicHttpsUrlSchema.parse('   ')).toBeUndefined();
    });

    it('validates non-empty values through strict schemas', () => {
      expect(
        trustedMediaUrlSchema.safeParse('https://res.cloudinary.com/demo/image/upload/a.jpg')
          .success,
      ).toBe(true);
      expect(trustedMediaUrlSchema.safeParse('https://evil.com/a.jpg').success).toBe(false);

      expect(
        googleMapsEmbedUrlSchema.safeParse('https://www.google.com/maps/embed?pb=123').success,
      ).toBe(true);
      expect(googleMapsEmbedUrlSchema.safeParse('https://evil.com/maps/embed?pb=123').success).toBe(
        false,
      );

      expect(publicHttpsUrlSchema.safeParse('https://instagram.com/tenetpg').success).toBe(true);
      expect(publicHttpsUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
    });
  });
});
