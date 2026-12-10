import cron from 'node-cron';
import {
  runGenerateInvoicesJob,
  runMealPromptsJob,
  runOverdueCheckJob,
  runReleaseWashingMachinesJob,
  runSendRemindersJob,
} from '../services/job-runner.service.js';
import { logger } from '../lib/logger.js';

let isRunning = false;

/**
 * Starts all scheduled cron jobs. Called once at server startup when
 * ENABLE_IN_PROCESS_SCHEDULER is enabled.
 */
export function startScheduler(): void {
  if (isRunning) {
    logger.warn('Scheduler already running');
    return;
  }

  // 1st of month at 9 AM: Generate invoices
  cron.schedule('0 9 1 * *', async () => {
    try {
      await runGenerateInvoicesJob();
    } catch (err: unknown) {
      logger.error({ err }, 'Monthly invoice generation failed');
    }
  });

  // 5th, 10th, 15th at 10 AM: Payment reminders
  cron.schedule('0 10 5,10,15 * *', async () => {
    try {
      await runSendRemindersJob();
    } catch (err: unknown) {
      logger.error({ err }, 'Payment reminder job failed');
    }
  });

  // Daily at 8 AM: Mark overdue
  cron.schedule('0 8 * * *', async () => {
    try {
      await runOverdueCheckJob();
    } catch (err: unknown) {
      logger.error({ err }, 'Daily overdue check failed');
    }
  });

  // Noon & 7 PM: Meal feedback prompt
  cron.schedule('0 12,19 * * *', async () => {
    try {
      await runMealPromptsJob();
    } catch (err: unknown) {
      logger.error({ err }, 'Meal feedback prompt job failed');
    }
  });

  // Every minute: Release expired washing machine timers
  cron.schedule('* * * * *', async () => {
    try {
      await runReleaseWashingMachinesJob();
    } catch (err: unknown) {
      logger.error({ err }, 'Washing machine timer expiry job failed');
    }
  });

  isRunning = true;
  logger.info('Scheduler started -- all cron jobs registered');
}

/**
 * Stops all cron jobs. Called during graceful shutdown.
 */
export function stopScheduler(): void {
  cron.getTasks().forEach((task) => task.stop());
  isRunning = false;
  logger.info('Scheduler stopped');
}
