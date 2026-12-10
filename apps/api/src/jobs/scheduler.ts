import cron from 'node-cron';
import {
  runDailyOverdueCheckJob,
  runMealFeedbackPromptsJob,
  runMonthlyInvoiceGenerationJob,
  runPaymentRemindersJob,
  runWashingMachineTimerReleaseJob,
} from '../services/job-runner.service.js';
import { logger } from '../lib/logger.js';

// Whether cron jobs are running
let isRunning = false;

/**
 * Starts all scheduled cron jobs. Called once at server startup.
 * All job logic, admin alerting, and live SSE broadcasts are handled by job-runner.service.ts.
 */
export function startScheduler(): void {
  if (isRunning) {
    logger.warn('Scheduler already running');
    return;
  }

  // 1st of month at 9 AM: Generate invoices
  cron.schedule('0 9 1 * *', async () => {
    try {
      await runMonthlyInvoiceGenerationJob('cron');
    } catch {
      // Logged, alerted, and broadcast by job-runner.service.ts
    }
  });

  // 5th, 10th, 15th at 10 AM: Payment reminders
  cron.schedule('0 10 5,10,15 * *', async () => {
    try {
      await runPaymentRemindersJob('cron');
    } catch {
      // Logged, alerted, and broadcast by job-runner.service.ts
    }
  });

  // Daily at 8 AM: Mark overdue
  cron.schedule('0 8 * * *', async () => {
    try {
      await runDailyOverdueCheckJob('cron');
    } catch {
      // Logged, alerted, and broadcast by job-runner.service.ts
    }
  });

  // Noon and 7 PM: Meal feedback prompt
  cron.schedule('0 12,19 * * *', async () => {
    try {
      await runMealFeedbackPromptsJob('cron');
    } catch {
      // Logged, alerted, and broadcast by job-runner.service.ts
    }
  });

  // Every minute: Release expired washing machine timers
  cron.schedule('* * * * *', async () => {
    try {
      await runWashingMachineTimerReleaseJob('cron');
    } catch {
      // Logged, alerted, and broadcast by job-runner.service.ts
    }
  });

  isRunning = true;
  logger.info('Scheduler started - all cron jobs registered');
}

/**
 * Stops all cron jobs. Called during graceful shutdown.
 */
export function stopScheduler(): void {
  cron.getTasks().forEach((task) => task.stop());
  isRunning = false;
  logger.info('Scheduler stopped');
}
