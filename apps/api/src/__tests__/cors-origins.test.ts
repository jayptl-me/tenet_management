import { describe, expect, it } from 'vitest';
import { resolveCorsOrigin } from '../lib/cors-origins.js';

describe('resolveCorsOrigin', () => {
  const prodConfig = {
    NODE_ENV: 'production' as const,
    FRONTEND_URL: 'https://pg-web.onrender.com/',
    PORTAL_URL: 'https://pg-portal.onrender.com/',
    CORS_EXTRA_ORIGINS: ['https://staging.example.com/'],
  };

  it('permits FRONTEND_URL in production', () => {
    expect(resolveCorsOrigin('https://pg-web.onrender.com', prodConfig)).toBe(
      'https://pg-web.onrender.com',
    );
  });

  it('permits PORTAL_URL in production for resident portal requests', () => {
    expect(resolveCorsOrigin('https://pg-portal.onrender.com', prodConfig)).toBe(
      'https://pg-portal.onrender.com',
    );
  });

  it('permits CORS_EXTRA_ORIGINS in production', () => {
    expect(resolveCorsOrigin('https://staging.example.com', prodConfig)).toBe(
      'https://staging.example.com',
    );
  });

  it('rejects localhost and unlisted origins in production', () => {
    expect(resolveCorsOrigin('http://localhost:3000', prodConfig)).toBeUndefined();
    expect(resolveCorsOrigin('http://localhost:8080', prodConfig)).toBeUndefined();
    expect(resolveCorsOrigin('http://127.0.0.1:3000', prodConfig)).toBeUndefined();
    expect(resolveCorsOrigin('https://evil.example.com', prodConfig)).toBeUndefined();
  });

  it('permits localhost and 127.0.0.1 on arbitrary ports in development', () => {
    const devConfig = {
      NODE_ENV: 'development' as const,
      FRONTEND_URL: 'http://localhost:3000',
      PORTAL_URL: undefined,
      CORS_EXTRA_ORIGINS: [],
    };

    expect(resolveCorsOrigin('http://localhost:55555', devConfig)).toBe('http://localhost:55555');
    expect(resolveCorsOrigin('http://127.0.0.1:42000', devConfig)).toBe('http://127.0.0.1:42000');
    expect(resolveCorsOrigin('https://evil.example.com', devConfig)).toBeUndefined();
  });
});
