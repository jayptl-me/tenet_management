import { describe, it, expect } from 'vitest';
import { validate } from '@scalar/openapi-parser';
import { createApp } from '../app.js';

describe('OpenAPI 3.1 contract & Scalar API docs', () => {
  const app = createApp();

  it('serves a valid OpenAPI 3.1.0 JSON document at GET /api/v1/openapi.json with all 203 operations', async () => {
    const res = await app.request('/api/v1/openapi.json');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');

    const doc = (await res.json()) as {
      openapi: string;
      paths: Record<string, Record<string, unknown>>;
      components: {
        securitySchemes: Record<string, unknown>;
        schemas: Record<string, unknown>;
      };
    };

    expect(doc.openapi).toBe('3.1.0');

    const validation = await validate(doc);
    expect(validation.valid).toBe(true);

    // Count HTTP operations under /api/v1
    const httpMethods = new Set(['get', 'post', 'put', 'patch', 'delete']);
    let opCount = 0;
    for (const [routePath, pathItem] of Object.entries(doc.paths)) {
      expect(routePath.startsWith('/api/v1/')).toBe(true);
      for (const method of Object.keys(pathItem)) {
        if (httpMethods.has(method.toLowerCase())) opCount++;
      }
    }
    expect(opCount).toBe(203);

    // Security schemes
    expect(doc.components.securitySchemes).toHaveProperty('BearerAuth');
    expect(doc.components.securitySchemes).toHaveProperty('SseQueryToken');

    // Shared envelope component schemas
    expect(doc.components.schemas).toHaveProperty('ErrorDetail');
    expect(doc.components.schemas).toHaveProperty('ErrorResponse');
    expect(doc.components.schemas).toHaveProperty('PaginationMeta');
    expect(doc.components.schemas).toHaveProperty('SuccessResponse');
    expect(doc.components.schemas).toHaveProperty('PaginatedResponse');
    expect(doc.components.schemas).toHaveProperty('HealthResponse');

    // SSE text/event-stream and PDF application/pdf documentation
    const sseOp = doc.paths['/api/v1/sse/admin']?.get as {
      responses: { '200': { content: Record<string, unknown> } };
      security: Array<Record<string, string[]>>;
    };
    expect(sseOp.responses['200'].content).toHaveProperty('text/event-stream');
    expect(sseOp.security).toEqual([{ BearerAuth: [] }, { SseQueryToken: [] }]);

    const pdfOp = doc.paths['/api/v1/invoices/{id}/pdf']?.get as {
      responses: { '200': { content: Record<string, unknown> } };
    };
    expect(pdfOp.responses['200'].content).toHaveProperty('application/pdf');
  });

  it('serves Scalar API Reference HTML at GET /api/v1/docs with scoped CSP', async () => {
    const docsRes = await app.request('/api/v1/docs');
    expect(docsRes.status).toBe(200);
    expect(docsRes.headers.get('content-type')).toContain('text/html');
    const html = await docsRes.text();
    expect(html).toContain('/api/v1/openapi.json');
    expect(docsRes.headers.get('content-security-policy')).toContain('https://cdn.jsdelivr.net');

    // Other routes retain strict script-src 'self'
    const healthRes = await app.request('/api/v1/health');
    expect(healthRes.headers.get('content-security-policy')).toContain("script-src 'self';");
  });

  it('preserves strictObject 400 validation error envelope', async () => {
    const res = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: 'password123', extraUnknownField: true }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { success: boolean; error: { code: string } };
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });
});
