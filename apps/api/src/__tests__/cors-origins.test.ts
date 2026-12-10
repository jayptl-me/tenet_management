import { afterEach, describe, expect, it, vi } from 'vitest';

const HARDCODED_LOCAL_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:8080',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:8080',
  'capacitor://localhost',
] as const;

async function loadResolveCorsOrigin(overrides: Record<string, string | undefined>) {
  vi.resetModules();

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      vi.stubEnv(key, value);
    }
  }

  const mod = await import('../lib/cors-origins.js');
  return mod.resolveCorsOrigin;
}

describe('resolveCorsOrigin', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  describe('production environment', () => {
    it('rejects hardcoded local origins when not explicitly configured', async () => {
      const resolveCorsOrigin = await loadResolveCorsOrigin({
        NODE_ENV: 'production',
        FRONTEND_URL: 'https://admin.example.com',
        PORTAL_URL: 'https://portal.example.com',
        CORS_EXTRA_ORIGINS: '',
      });

      for (const origin of HARDCODED_LOCAL_ORIGINS) {
        expect(resolveCorsOrigin(origin)).toBeUndefined();
      }

      // Arbitrary localhost / 127.0.0.1 ports are also rejected in production
      expect(resolveCorsOrigin('http://localhost:54321')).toBeUndefined();
      expect(resolveCorsOrigin('http://127.0.0.1:49152')).toBeUndefined();
      expect(resolveCorsOrigin('https://untrusted.example.com')).toBeUndefined();
    });

    it('accepts explicitly configured FRONTEND_URL, PORTAL_URL, and CORS_EXTRA_ORIGINS', async () => {
      const resolveCorsOrigin = await loadResolveCorsOrigin({
        NODE_ENV: 'production',
        FRONTEND_URL: 'https://admin.example.com/',
        PORTAL_URL: 'https://portal.example.com/',
        CORS_EXTRA_ORIGINS: 'https://preview.example.com/, https://staging.example.com',
      });

      expect(resolveCorsOrigin('https://admin.example.com')).toBe('https://admin.example.com');
      expect(resolveCorsOrigin('https://portal.example.com')).toBe('https://portal.example.com');
      expect(resolveCorsOrigin('https://preview.example.com')).toBe('https://preview.example.com');
      expect(resolveCorsOrigin('https://staging.example.com')).toBe('https://staging.example.com');
    });

    it('accepts capacitor://localhost in production only when explicitly listed in CORS_EXTRA_ORIGINS', async () => {
      const resolveCorsOrigin = await loadResolveCorsOrigin({
        NODE_ENV: 'production',
        FRONTEND_URL: 'https://admin.example.com',
        PORTAL_URL: 'https://portal.example.com',
        CORS_EXTRA_ORIGINS: 'capacitor://localhost',
      });

      expect(resolveCorsOrigin('capacitor://localhost')).toBe('capacitor://localhost');
      expect(resolveCorsOrigin('http://localhost:3000')).toBeUndefined();
      expect(resolveCorsOrigin('http://localhost:5173')).toBeUndefined();
    });
  });

  describe('non-production environments', () => {
    it('accepts hardcoded local origins and arbitrary localhost ports in development', async () => {
      const resolveCorsOrigin = await loadResolveCorsOrigin({
        NODE_ENV: 'development',
        FRONTEND_URL: 'https://admin.example.com',
        PORTAL_URL: undefined,
        CORS_EXTRA_ORIGINS: '',
      });

      for (const origin of HARDCODED_LOCAL_ORIGINS) {
        expect(resolveCorsOrigin(origin)).toBe(origin);
      }

      expect(resolveCorsOrigin('http://localhost:54321')).toBe('http://localhost:54321');
      expect(resolveCorsOrigin('http://127.0.0.1:49152')).toBe('http://127.0.0.1:49152');
      expect(resolveCorsOrigin('https://admin.example.com')).toBe('https://admin.example.com');
      expect(resolveCorsOrigin('https://untrusted.example.com')).toBeUndefined();
    });

    it('accepts hardcoded local origins and arbitrary localhost ports in test', async () => {
      const resolveCorsOrigin = await loadResolveCorsOrigin({
        NODE_ENV: 'test',
        FRONTEND_URL: 'https://admin.example.com',
        PORTAL_URL: undefined,
        CORS_EXTRA_ORIGINS: '',
      });

      for (const origin of HARDCODED_LOCAL_ORIGINS) {
        expect(resolveCorsOrigin(origin)).toBe(origin);
      }

      expect(resolveCorsOrigin('http://localhost:61234')).toBe('http://localhost:61234');
      expect(resolveCorsOrigin('https://untrusted.example.com')).toBeUndefined();
    });
  });
});
