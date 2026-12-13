import { describe, expect, it } from 'vitest';
import { env } from '../lib/env.js';
import { httpImageUrlSchema, isOwnImageUrl, ownImageUrlSchema } from '../lib/evidence-url.js';

describe('evidence-url origin and schema guards', () => {
  const cloud = env.CLOUDINARY_CLOUD_NAME;
  const validHttps = `https://res.cloudinary.com/${cloud}/image/upload/v1712345678/pg/receipt.jpg`;
  const validHttp = `http://res.cloudinary.com/${cloud}/image/upload/v1/profile.png`;

  describe('isOwnImageUrl', () => {
    it('accepts valid http and https Cloudinary URLs for the configured cloud name', () => {
      expect(isOwnImageUrl(validHttps)).toBe(true);
      expect(isOwnImageUrl(validHttp)).toBe(true);
      expect(
        isOwnImageUrl(
          `HTTPS://RES.CLOUDINARY.COM/${cloud.toUpperCase()}/image/upload/v1/receipt.webp`,
        ),
      ).toBe(true);
    });

    it('rejects wrong cloud names and cloud name prefix collisions', () => {
      expect(
        isOwnImageUrl('https://res.cloudinary.com/other-cloud/image/upload/v1/receipt.jpg'),
      ).toBe(false);
      expect(
        isOwnImageUrl(`https://res.cloudinary.com/${cloud}2/image/upload/v1/receipt.jpg`),
      ).toBe(false);
      expect(isOwnImageUrl(`https://res.cloudinary.com/${cloud}`)).toBe(false);
    });

    it('rejects foreign hosts and spoofed Cloudinary hostnames', () => {
      expect(isOwnImageUrl(`https://evil.com/${cloud}/image/upload/v1/receipt.jpg`)).toBe(false);
      expect(isOwnImageUrl(`https://evilcloudinary.com/${cloud}/image/upload/v1/receipt.jpg`)).toBe(
        false,
      );
      expect(
        isOwnImageUrl(`https://sub.res.cloudinary.com/${cloud}/image/upload/v1/receipt.jpg`),
      ).toBe(false);
      expect(
        isOwnImageUrl(`https://res.cloudinary.com.attacker.com/${cloud}/image/upload/v1/a.jpg`),
      ).toBe(false);
    });

    it('rejects non-HTTP schemes and malformed URLs', () => {
      expect(isOwnImageUrl('javascript:alert(1)')).toBe(false);
      expect(isOwnImageUrl('data:image/png;base64,AAAA')).toBe(false);
      expect(isOwnImageUrl('file:///etc/passwd')).toBe(false);
      expect(isOwnImageUrl(`ftp://res.cloudinary.com/${cloud}/image/upload/v1/receipt.jpg`)).toBe(
        false,
      );
      expect(isOwnImageUrl('not-a-url')).toBe(false);
      expect(isOwnImageUrl('http://[invalid-host]/path')).toBe(false);
      expect(isOwnImageUrl('')).toBe(false);
    });
  });

  describe('httpImageUrlSchema', () => {
    it('accepts valid http and https URLs up to 2048 characters', () => {
      expect(httpImageUrlSchema.safeParse(validHttps).success).toBe(true);
      expect(httpImageUrlSchema.safeParse('http://example.com/photo.jpg').success).toBe(true);

      const prefix = 'https://example.com/';
      const exactMax = prefix + 'a'.repeat(2048 - prefix.length);
      expect(exactMax).toHaveLength(2048);
      expect(httpImageUrlSchema.safeParse(exactMax).success).toBe(true);
    });

    it('rejects non-HTTP schemes, invalid URLs, and oversized URLs (> 2048 chars)', () => {
      expect(httpImageUrlSchema.safeParse('ftp://example.com/photo.jpg').success).toBe(false);
      expect(httpImageUrlSchema.safeParse('javascript:alert(1)').success).toBe(false);
      expect(httpImageUrlSchema.safeParse('data:image/png;base64,AAAA').success).toBe(false);
      expect(httpImageUrlSchema.safeParse('not-a-url').success).toBe(false);

      const prefix = 'https://example.com/';
      const oversized = prefix + 'a'.repeat(2049 - prefix.length);
      expect(oversized).toHaveLength(2049);
      const parsed = httpImageUrlSchema.safeParse(oversized);
      expect(parsed.success).toBe(false);
      if (!parsed.success) {
        expect(parsed.error.issues[0]?.message).toBe('Photo URL too long');
      }
    });
  });

  describe('ownImageUrlSchema', () => {
    it('accepts valid own-origin Cloudinary URLs', () => {
      expect(ownImageUrlSchema.safeParse(validHttps).success).toBe(true);
      expect(ownImageUrlSchema.safeParse(validHttp).success).toBe(true);
    });

    it('rejects foreign hosts, wrong cloud names, non-HTTP schemes, and oversized URLs', () => {
      const foreign = ownImageUrlSchema.safeParse('https://example.com/receipt.jpg');
      expect(foreign.success).toBe(false);
      if (!foreign.success) {
        expect(foreign.error.issues[0]?.message).toBe(
          'Photo must be uploaded through this property, not linked from another site',
        );
      }

      const wrongCloud = ownImageUrlSchema.safeParse(
        'https://res.cloudinary.com/wrong-cloud/image/upload/v1/receipt.jpg',
      );
      expect(wrongCloud.success).toBe(false);

      const nonHttp = ownImageUrlSchema.safeParse(
        `ftp://res.cloudinary.com/${cloud}/image/upload/v1/receipt.jpg`,
      );
      expect(nonHttp.success).toBe(false);

      const prefix = `https://res.cloudinary.com/${cloud}/image/upload/`;
      const oversizedOwn = prefix + 'a'.repeat(2049 - prefix.length);
      expect(oversizedOwn).toHaveLength(2049);
      const oversizedResult = ownImageUrlSchema.safeParse(oversizedOwn);
      expect(oversizedResult.success).toBe(false);
    });
  });
});
