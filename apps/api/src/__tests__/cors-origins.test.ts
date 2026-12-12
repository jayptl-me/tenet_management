import { describe, it, expect } from 'vitest';
import { resolveCorsOrigin } from '../lib/cors-origins.js';
import { env } from '../lib/env.js';

interface CorsEnvOverrides {
  NODE_ENV?: 'development' | 'production' | 'test';
  FRONTEND_URL?: string;
  PORTAL_URL?: string | undefined;
  CORS_EXTRA_ORIGINS?: string[];
}

function withCorsEnv(overrides: CorsEnvOverrides, run: () => void): void {
  const mutableEnv = env as {
    NODE_ENV: 'development' | 'production' | 'test';
    FRONTEND_URL: string;
    PORTAL_URL: string | undefined;
    CORS_EXTRA_ORIGINS: string[];
  };
  const saved = {
    NODE_ENV: mutableEnv.NODE_ENV,
    FRONTEND_URL: mutableEnv.FRONTEND_URL,
    PORTAL_URL: mutableEnv.PORTAL_URL,
    CORS_EXTRA_ORIGINS: mutableEnv.CORS_EXTRA_ORIGINS,
  };

  if ('NODE_ENV' in overrides && overrides.NODE_ENV !== undefined) {
    mutableEnv.NODE_ENV = overrides.NODE_ENV;
  }
  if ('FRONTEND_URL' in overrides && overrides.FRONTEND_URL !== undefined) {
    mutableEnv.FRONTEND_URL = overrides.FRONTEND_URL;
  }
  if ('PORTAL_URL' in overrides) {
    mutableEnv.PORTAL_URL = overrides.PORTAL_URL;
  }
  if ('CORS_EXTRA_ORIGINS' in overrides && overrides.CORS_EXTRA_ORIGINS !== undefined) {
    mutableEnv.CORS_EXTRA_ORIGINS = overrides.CORS_EXTRA_ORIGINS;
  }

  try {
    run();
  } finally {
    mutableEnv.NODE_ENV = saved.NODE_ENV;
    mutableEnv.FRONTEND_URL = saved.FRONTEND_URL;
    mutableEnv.PORTAL_URL = saved.PORTAL_URL;
    mutableEnv.CORS_EXTRA_ORIGINS = saved.CORS_EXTRA_ORIGINS;
  }
}

const LOCAL_DEFAULT_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
  'http://localhost:8080',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:8080',
  'capacitor://localhost',
] as const;

describe('resolveCorsOrigin', () => {
  it('rejects hardcoded local defaults and arbitrary localhost ports in production', () => {
    withCorsEnv(
      {
        NODE_ENV: 'production',
        FRONTEND_URL: 'https://admin.example.com',
        PORTAL_URL: 'https://portal.example.com',
        CORS_EXTRA_ORIGINS: [],
      },
      () => {
        for (const origin of LOCAL_DEFAULT_ORIGINS) {
          expect(resolveCorsOrigin(origin)).toBeUndefined();
        }
        expect(resolveCorsOrigin('http://localhost:49152')).toBeUndefined();
        expect(resolveCorsOrigin('http://127.0.0.1:49152')).toBeUndefined();
      },
    );
  });

  it('allows explicit production URLs from FRONTEND_URL, PORTAL_URL, and CORS_EXTRA_ORIGINS', () => {
    withCorsEnv(
      {
        NODE_ENV: 'production',
        FRONTEND_URL: 'https://admin.example.com',
        PORTAL_URL: 'https://portal.example.com',
        CORS_EXTRA_ORIGINS: ['https://preview.example.com', 'capacitor://localhost'],
      },
      () => {
        expect(resolveCorsOrigin('https://admin.example.com')).toBe('https://admin.example.com');
        expect(resolveCorsOrigin('https://portal.example.com')).toBe('https://portal.example.com');
        expect(resolveCorsOrigin('https://preview.example.com')).toBe(
          'https://preview.example.com',
        );
        expect(resolveCorsOrigin('capacitor://localhost')).toBe('capacitor://localhost');
      },
    );
  });

  it('strips trailing slashes from configured origins and ignores empty CORS_EXTRA_ORIGINS items', () => {
    withCorsEnv(
      {
        NODE_ENV: 'production',
        FRONTEND_URL: 'https://admin.example.com/',
        PORTAL_URL: 'https://portal.example.com/',
        CORS_EXTRA_ORIGINS: ['', '   ', '  https://staging.example.com/  '],
      },
      () => {
        expect(resolveCorsOrigin('https://admin.example.com')).toBe('https://admin.example.com');
        expect(resolveCorsOrigin('https://portal.example.com')).toBe('https://portal.example.com');
        expect(resolveCorsOrigin('https://staging.example.com')).toBe(
          'https://staging.example.com',
        );
        expect(resolveCorsOrigin('')).toBeUndefined();
        expect(resolveCorsOrigin('   ')).toBeUndefined();
      },
    );
  });

  it('rejects unknown origins in production and development', () => {
    withCorsEnv(
      {
        NODE_ENV: 'production',
        FRONTEND_URL: 'https://admin.example.com',
        PORTAL_URL: undefined,
        CORS_EXTRA_ORIGINS: [],
      },
      () => {
        expect(resolveCorsOrigin('https://evil.example.com')).toBeUndefined();
        expect(resolveCorsOrigin('https://admin.example.com.evil.com')).toBeUndefined();
        expect(resolveCorsOrigin('not-a-valid-url')).toBeUndefined();
      },
    );

    withCorsEnv(
      {
        NODE_ENV: 'development',
        FRONTEND_URL: 'https://admin.example.com',
        PORTAL_URL: undefined,
        CORS_EXTRA_ORIGINS: [],
      },
      () => {
        expect(resolveCorsOrigin('https://evil.example.com')).toBeUndefined();
        expect(resolveCorsOrigin('ftp://localhost:3000')).toBeUndefined();
        expect(resolveCorsOrigin('not-a-valid-url')).toBeUndefined();
      },
    );
  });

  it('allows local defaults and random localhost/127.0.0.1 ports in development and test', () => {
    for (const mode of ['development', 'test'] as const) {
      withCorsEnv(
        {
          NODE_ENV: mode,
          FRONTEND_URL: 'https://admin.example.com',
          PORTAL_URL: undefined,
          CORS_EXTRA_ORIGINS: [],
        },
        () => {
          for (const origin of LOCAL_DEFAULT_ORIGINS) {
            expect(resolveCorsOrigin(origin)).toBe(origin);
          }
          expect(resolveCorsOrigin('http://localhost:54321')).toBe('http://localhost:54321');
          expect(resolveCorsOrigin('http://127.0.0.1:54321')).toBe('http://127.0.0.1:54321');
          expect(resolveCorsOrigin('https://localhost:3443')).toBe('https://localhost:3443');
          expect(resolveCorsOrigin('https://admin.example.com')).toBe('https://admin.example.com');
        },
      );
    }
  });
});
