import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import { compress } from 'hono/compress';
import { logger as honoLogger } from 'hono/logger';
import { env } from './lib/env.js';
import { resolveCorsOrigin } from './lib/cors-origins.js';
import { logger } from './lib/logger.js';
import { connectDatabase, disconnectDatabase, isDatabaseConnected } from './lib/db.js';
import { securityHeaders } from './middleware/security.js';
import { requestId } from './middleware/requestId.js';
import { globalErrorHandler } from './middleware/errorHandler.js';
import { generalMutationLimiter } from './middleware/rateLimiter.js';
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
import exportRoutes from './routes/exports.js';
import { startScheduler, stopScheduler } from './jobs/scheduler.js';
import { startEventBusFanout, stopEventBusFanout } from './lib/eventBus.js';

const app = new Hono();

// ── Global Middleware Stack ──────────────────────────────
app.use('*', compress());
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
    allowHeaders: ['Authorization', 'Content-Type', 'X-Request-Id', 'Idempotency-Key'],
    exposeHeaders: [
      'X-Request-Id',
      'Content-Disposition',
      'X-Export-Row-Count',
      'X-Export-Truncated',
      'X-Export-Limit',
    ],
  }),
);
app.use('*', requestId);
app.use('*', securityHeaders);

if (env.NODE_ENV === 'development') {
  app.use('*', honoLogger());
}

// ── API v1 ──────────────────────────────────────────────
const api = new Hono().basePath('/api/v1');

// Apply mutation rate limiter to all API routes (30 req/min for POST/PUT/DELETE)
api.use('*', generalMutationLimiter);

export function createHealthHandler(checkDb: () => boolean = isDatabaseConnected) {
  return (c: Context) => {
    const dbOk = checkDb();
    return c.json(
      {
        status: dbOk ? 'ok' : 'degraded',
        timestamp: new Date().toISOString(),
        mongodb: dbOk ? 'connected' : 'disconnected',
        uptime: process.uptime(),
        bunVersion: typeof Bun !== 'undefined' ? Bun.version : 'node',
        memory: process.memoryUsage(),
      },
      dbOk ? 200 : 503,
    );
  };
}

export const healthHandler = createHealthHandler();

api.get('/health', healthHandler);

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
api.route('/exports', exportRoutes);

app.onError(globalErrorHandler);
api.all('*', (c) =>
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
app.route('/', api);

// ── Server Start ────────────────────────────────────────
if (typeof Bun !== 'undefined' && env.NODE_ENV !== 'test') {
  const server = Bun.serve({
    fetch: app.fetch,
    port: env.PORT,
    idleTimeout: 120,
  });

  logger.info({ port: env.PORT }, `Server running on http://localhost:${env.PORT}`);

  try {
    await connectDatabase();
    await startEventBusFanout();
    if (env.ENABLE_IN_PROCESS_CRON) {
      startScheduler();
    } else {
      logger.info('In-process cron scheduler disabled via ENABLE_IN_PROCESS_CRON=false');
    }
  } catch (error) {
    logger.fatal({ err: error }, 'Failed to start server — database offline');
    process.exit(1);
  }

  // ── Graceful Shutdown ───────────────────────────────────
  const shutdown = async (signal: string): Promise<void> => {
    logger.info(`${signal} — shutting down`);
    server.stop(true);
    stopScheduler();
    await stopEventBusFanout();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });

  // ── Self-Ping (Render free tier keep-alive) ─────────────
  if (env.NODE_ENV === 'production') {
    setInterval(
      () => {
        fetch(`http://localhost:${env.PORT}/api/v1/health`)
          .then(() => {})
          .catch(() => {});
      },
      4 * 60 * 1000,
    );
  }
}

// No default export — Bun auto-starts if it finds `export default { fetch }`.
// We call Bun.serve() explicitly above, so no default export here.
