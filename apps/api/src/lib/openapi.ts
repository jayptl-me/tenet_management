import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import type { RouteConfig, RouteHandler } from '@hono/zod-openapi';
import { buildErrorResponse } from './errors.js';

export { OpenAPIHono, createRoute, z };

/**
 * Register an OpenAPI route with full request validation type inference
 * while allowing standard Hono Response returns without requiring explicit
 * status codes on every existing c.json() call.
 */
export function registerRoute<R extends RouteConfig>(
  router: OpenAPIHono,
  route: R,
  handler: (c: Parameters<RouteHandler<R>>[0]) => Response | void | Promise<Response | void>,
): void {
  router.openapi(route, handler as never);
}

/**
 * Create an OpenAPIHono router whose Zod validation hook delegates to the
 * shared buildErrorResponse helper so 400 error envelopes stay identical to
 * globalErrorHandler.
 */
export function createOpenAPIHono() {
  return new OpenAPIHono({
    defaultHook: (result, c) => {
      if (!result.success) {
        return buildErrorResponse(c, result.error);
      }
    },
  });
}

// ── Shared OpenAPI Component Schemas ────────────────────

export const ErrorDetailSchema = z
  .object({
    code: z.string().openapi({ example: 'VALIDATION_ERROR' }),
    message: z.string().openapi({ example: 'Please check the highlighted fields and try again.' }),
    requestId: z.string().optional().openapi({ example: 'req_01J9XYZ' }),
    details: z.record(z.unknown()).optional(),
    debugMessage: z.string().optional(),
    debugStack: z.string().optional(),
  })
  .openapi('ErrorDetail');

export const ErrorResponseSchema = z
  .object({
    success: z.boolean().openapi({ example: false }),
    error: ErrorDetailSchema,
  })
  .openapi('ErrorResponse');

export const PaginationMetaSchema = z
  .object({
    total: z.number().int().nonnegative().openapi({ example: 42 }),
    page: z.number().int().positive().openapi({ example: 1 }),
    limit: z.number().int().positive().openapi({ example: 20 }),
    totalPages: z.number().int().nonnegative().openapi({ example: 3 }),
  })
  .openapi('PaginationMeta');

export const SuccessResponseSchema = z
  .object({
    success: z.boolean().openapi({ example: true }),
    data: z.unknown().optional(),
    message: z.string().optional(),
  })
  .passthrough()
  .openapi('SuccessResponse');

export const PaginatedResponseSchema = z
  .object({
    success: z.boolean().openapi({ example: true }),
    data: z.array(z.unknown()),
    meta: PaginationMetaSchema,
  })
  .passthrough()
  .openapi('PaginatedResponse');

export const HealthResponseSchema = z
  .object({
    status: z.enum(['ok', 'degraded']).openapi({ example: 'ok' }),
    timestamp: z.string().datetime().openapi({ example: '2026-01-01T00:00:00.000Z' }),
    mongodb: z.enum(['connected', 'disconnected']).openapi({ example: 'connected' }),
    uptime: z.number().openapi({ example: 123.45 }),
    bunVersion: z.string().openapi({ example: '1.3.0' }),
    memory: z.record(z.number()),
  })
  .openapi('HealthResponse');

/**
 * Register shared component schemas and security schemes on the root OpenAPIHono app.
 */
export function registerOpenAPIComponents(app: OpenAPIHono): void {
  app.openAPIRegistry.registerComponent('securitySchemes', 'BearerAuth', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
    description: 'JWT access token passed in the Authorization: Bearer <token> header.',
  });

  app.openAPIRegistry.registerComponent('securitySchemes', 'SseQueryToken', {
    type: 'apiKey',
    in: 'query',
    name: 'token',
    description: 'JWT access token passed via ?token= query parameter for EventSource clients.',
  });

  app.openAPIRegistry.register('ErrorDetail', ErrorDetailSchema);
  app.openAPIRegistry.register('ErrorResponse', ErrorResponseSchema);
  app.openAPIRegistry.register('PaginationMeta', PaginationMetaSchema);
  app.openAPIRegistry.register('SuccessResponse', SuccessResponseSchema);
  app.openAPIRegistry.register('PaginatedResponse', PaginatedResponseSchema);
  app.openAPIRegistry.register('HealthResponse', HealthResponseSchema);
}

// ── Security Requirement Presets ────────────────────────

export const bearerSecurity: Array<Record<string, string[]>> = [{ BearerAuth: [] }];
export const sseSecurity: Array<Record<string, string[]>> = [
  { BearerAuth: [] },
  { SseQueryToken: [] },
];
export const publicSecurity: Array<Record<string, string[]>> = [];

// ── Route Definition Helpers ────────────────────────────

export const idParam = z.object({
  id: z
    .string()
    .min(1)
    .openapi({ param: { name: 'id', in: 'path' }, example: '65f1a2b3c4d5e6f7a8b9c0d1' }),
});

export const paginationQuery = {
  page: z.string().optional().openapi({ example: '1', description: 'Page number (1-indexed)' }),
  limit: z.string().optional().openapi({ example: '20', description: 'Items per page (max 100)' }),
  sort: z.string().optional().openapi({ example: 'createdAt', description: 'Sort field' }),
  order: z.enum(['asc', 'desc']).optional().openapi({ example: 'desc', description: 'Sort order' }),
};

export function jsonBody<T extends z.ZodTypeAny>(schema: T, required = true) {
  return {
    body: {
      content: {
        'application/json': { schema },
      },
      required,
    },
  };
}

export function multipartBody(description = 'Multipart form data payload') {
  return {
    body: {
      description,
      content: {
        'multipart/form-data': {
          schema: z.record(z.unknown()),
        },
      },
      required: true,
    },
  };
}

export function errorResponse(description: string) {
  return {
    description,
    content: {
      'application/json': {
        schema: ErrorResponseSchema,
      },
    },
  };
}

export const defaultErrorResponses = {
  400: errorResponse('Bad request or validation error'),
  401: errorResponse('Authentication required or invalid token'),
  403: errorResponse('Forbidden'),
  404: errorResponse('Resource not found'),
  409: errorResponse('Conflict'),
  423: errorResponse('Resource locked'),
  500: errorResponse('Internal server error'),
  503: errorResponse('Service unavailable'),
};

export function jsonSuccess(
  description: string,
  schema: z.ZodTypeAny = SuccessResponseSchema,
) {
  return {
    description,
    content: {
      'application/json': {
        schema,
      },
    },
  };
}

export function pdfSuccess(description = 'PDF document') {
  return {
    description,
    content: {
      'application/pdf': {
        schema: z.string().openapi({ format: 'binary' }),
      },
    },
  };
}

export function sseSuccess(description = 'Server-Sent Events stream') {
  return {
    description,
    content: {
      'text/event-stream': {
        schema: z.string(),
      },
    },
  };
}

export const OPENAPI_DOC_CONFIG = {
  openapi: '3.1.0',
  info: {
    title: 'Tenet PG Management API',
    version: '1.0.0',
    description:
      'REST and Server-Sent Events API for PG accommodation management, resident portal, guardian portal, and visitor desk.',
  },
  servers: [
    {
      url: '/',
      description: 'Current API server',
    },
  ],
};
