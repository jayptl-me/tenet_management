import { env } from './lib/env.js';
import { logger } from './lib/logger.js';
import { connectDatabase, disconnectDatabase } from './lib/db.js';
import { startScheduler, stopScheduler } from './jobs/scheduler.js';
import { createApp } from './app.js';

export { createApp } from './app.js';

const app = createApp();

// ── Server Start ────────────────────────────────────────
const server = Bun.serve({
  fetch: app.fetch,
  port: env.PORT,
  idleTimeout: 120,
});

logger.info({ port: env.PORT }, `Server running on http://localhost:${env.PORT}`);

try {
  await connectDatabase();
  startScheduler();
} catch (error) {
  logger.fatal({ err: error }, 'Failed to start server — database offline');
  process.exit(1);
}

// ── Graceful Shutdown ───────────────────────────────────
async function shutdown(signal: string): Promise<void> {
  logger.info(`${signal} — shutting down`);
  server.stop(true);
  stopScheduler();
  await disconnectDatabase();
  process.exit(0);
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

// ── Self-Ping (Render free tier keep-alive) ─────────────
function setupSelfPing(): void {
  if (env.NODE_ENV !== 'production') return;

  setInterval(
    () => {
      fetch(`http://localhost:${env.PORT}/api/v1/health`)
        .then(() => {})
        .catch(() => {});
    },
    4 * 60 * 1000,
  );
}

setupSelfPing();

// No default export — Bun auto-starts if it finds `export default { fetch }`.
// We call Bun.serve() explicitly above, so no default export here.
