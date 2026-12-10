import { cors } from 'hono/cors';
import { compress } from 'hono/compress';
import { logger as honoLogger } from 'hono/logger';
import { Scalar } from '@scalar/hono-api-reference';
import { env } from './lib/env.js';
import { resolveCorsOrigin } from './lib/cors-origins.js';
import { isDatabaseConnected } from './lib/db.js';
import { securityHeaders } from './middleware/security.js';
import { requestId } from './middleware/requestId.js';
import { globalErrorHandler } from './middleware/errorHandler.js';
import { generalMutationLimiter } from './middleware/rateLimiter.js';
import {
  createOpenAPIHono,
  createRoute,
  registerOpenAPIComponents,
  HealthResponseSchema,
  OPENAPI_DOC_CONFIG,
  publicSecurity,
} from './lib/openapi.js';
import authRoutes from './routes/auth.js';
import floorRoutes from './routes/floors.js';
import roomRoutes from './routes/rooms.js';
import tenantRoutes from './routes/tenants.js';
import complaintRoutes from './routes/complaints.js';
import serviceRoutes from './routes/services.js';
import mealRoutes from './routes/meals.js';
import menuRoutes from './routes/menus.js';
import noticeRoutes from './routes/notices.js';
import visitorRoutes from './routes/visitors.js';
import assetRoutes from './routes/assets.js';
import attendanceRoutes from './routes/attendance.js';
import leaveRoutes from './routes/leaves.js';
import guardianRoutes from './routes/guardians.js';
import enquiryRoutes from './routes/enquiries.js';
import dashboardRoutes from './routes/dashboard.js';
import appConfigRoutes from './routes/appConfig.js';
import paymentRoutes from './routes/payments.js';
import invoiceRoutes from './routes/invoices.js';
import electricityRoutes from './routes/electricity.js';
import jobRoutes from './routes/jobs.js';
import notificationRoutes from './routes/notifications.js';
import sseRoutes from './routes/sse.js';
import laundryRoutes from './routes/laundry.js';
import washingMachineRoutes from './routes/washingMachines.js';
import auditRoutes from './routes/audit.js';

const healthRoute = createRoute({
  method: 'get',
  path: '/health',
  tags: ['System'],
  summary: 'API health check',
  description: 'Returns server uptime, runtime version, memory usage, and MongoDB connectivity status.',
  security: publicSecurity,
  responses: {
    200: {
      description: 'API and database are healthy',
      content: {
        'application/json': {
          schema: HealthResponseSchema,
        },
      },
    },
    503: {
      description: 'Database is disconnected (degraded)',
      content: {
        'application/json': {
          schema: HealthResponseSchema,
        },
      },
    },
  },
});

/**
 * Build the Hono/OpenAPIHono application without starting Bun.serve or connecting to MongoDB.
 */
export function createApp() {
  const app = createOpenAPIHono();
  registerOpenAPIComponents(app);

  // ── Global Middleware Stack ──────────────────────────────
  if (typeof CompressionStream !== 'undefined') {
    app.use('*', compress());
  }
  // CORS: admin web (FRONTEND_URL) + Flutter portal (PORTAL_URL / localhost dev)
  app.use(
    '*',
    cors({
      origin: (origin) => {
        // Native Flutter / curl / server-to-server: no Origin header
        if (!origin) return origin;
        return resolveCorsOrigin(origin) ?? '';
      },
      credentials: true,
      maxAge: 86400,
      allowHeaders: ['Authorization', 'Content-Type', 'X-Request-Id'],
      exposeHeaders: ['X-Request-Id'],
    }),
  );
  app.use('*', requestId);
  app.use('*', securityHeaders);

  if (env.NODE_ENV === 'development') {
    app.use('*', honoLogger());
  }

  // ── API v1 ──────────────────────────────────────────────
  const api = createOpenAPIHono();

  // Apply mutation rate limiter to all API routes (30 req/min for POST/PUT/DELETE)
  api.use('*', generalMutationLimiter);

  api.openapi(healthRoute, (c) => {
    const dbOk = isDatabaseConnected();
    const memory = process.memoryUsage();
    return c.json(
      {
        status: (dbOk ? 'ok' : 'degraded') as 'ok' | 'degraded',
        timestamp: new Date().toISOString(),
        mongodb: (dbOk ? 'connected' : 'disconnected') as 'connected' | 'disconnected',
        uptime: process.uptime(),
        bunVersion: typeof Bun !== 'undefined' ? Bun.version : process.version,
        memory: {
          rss: memory.rss,
          heapTotal: memory.heapTotal,
          heapUsed: memory.heapUsed,
          external: memory.external,
          arrayBuffers: memory.arrayBuffers,
        },
      },
      dbOk ? 200 : 503,
    );
  });

  api.route('/auth', authRoutes);
  api.route('/floors', floorRoutes);
  api.route('/rooms', roomRoutes);
  api.route('/tenants', tenantRoutes);
  api.route('/complaints', complaintRoutes);
  api.route('/services', serviceRoutes);
  api.route('/meals', mealRoutes);
  api.route('/menus', menuRoutes);
  api.route('/notices', noticeRoutes);
  api.route('/visitors', visitorRoutes);
  api.route('/assets', assetRoutes);
  api.route('/attendance', attendanceRoutes);
  api.route('/leaves', leaveRoutes);
  api.route('/guardians', guardianRoutes);
  api.route('/enquiries', enquiryRoutes);
  api.route('/dashboard', dashboardRoutes);
  api.route('/app-config', appConfigRoutes);
  api.route('/payments', paymentRoutes);
  api.route('/invoices', invoiceRoutes);
  api.route('/electricity', electricityRoutes);
  api.route('/jobs', jobRoutes);
  api.route('/notifications', notificationRoutes);
  api.route('/sse', sseRoutes);
  api.route('/laundry-slots', laundryRoutes);
  api.route('/washing-machines', washingMachineRoutes);
  api.route('/audit-logs', auditRoutes);

  app.onError(globalErrorHandler);
  app.route('/api/v1', api);

  // ── OpenAPI 3.1 JSON & Scalar API Reference UI ──────────
  app.doc31('/api/v1/openapi.json', OPENAPI_DOC_CONFIG);

  app.get(
    '/api/v1/docs',
    Scalar({
      url: '/api/v1/openapi.json',
      pageTitle: 'Tenet PG Management API Reference',
      theme: 'default',
    }),
  );

  // Catch-all 404 for unknown /api/v1 routes
  app.all('/api/v1/*', (c) =>
    c.json(
      {
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: `Route ${c.req.method} ${c.req.path} not found`,
        },
      },
      404,
    ),
  );

  return app;
}
