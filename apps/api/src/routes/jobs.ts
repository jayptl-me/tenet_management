import { Hono } from 'hono';
import { env } from '../lib/env.js';
import {
  runDailyOverdueCheckJob,
  runMealFeedbackPromptsJob,
  runMonthlyInvoiceGenerationJob,
  runPaymentRemindersJob,
  runWashingMachineTimerReleaseJob,
} from '../services/job-runner.service.js';

const jobs = new Hono();

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

// Middleware to protect routes with the cron secret
jobs.use('*', async (c, next) => {
  const secret = c.req.header('x-cron-secret');
  if (!secret || secret !== env.CRON_SECRET) {
    return c.json(
      {
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Invalid or missing cron secret' },
      },
      401,
    );
  }
  await next();
});

// POST /jobs/generate-invoices
jobs.post('/generate-invoices', async (c) => {
  try {
    const result = await runMonthlyInvoiceGenerationJob('http');
    return c.json({
      success: true,
      message: 'Monthly invoice generation complete',
      data: result,
    });
  } catch (err: unknown) {
    return c.json(
      {
        success: false,
        error: {
          code: 'JOB_FAILED',
          message: getErrorMessage(err, 'Invoice generation failed'),
        },
      },
      500,
    );
  }
});

// POST /jobs/overdue-check
jobs.post('/overdue-check', async (c) => {
  try {
    const result = await runDailyOverdueCheckJob('http');
    return c.json({
      success: true,
      message: 'Daily overdue check complete',
      data: result,
    });
  } catch (err: unknown) {
    return c.json(
      {
        success: false,
        error: {
          code: 'JOB_FAILED',
          message: getErrorMessage(err, 'Overdue check failed'),
        },
      },
      500,
    );
  }
});

// POST /jobs/send-reminders
jobs.post('/send-reminders', async (c) => {
  try {
    const result = await runPaymentRemindersJob('http');
    return c.json({
      success: true,
      message: 'Payment reminders processed',
      data: result,
    });
  } catch (err: unknown) {
    return c.json(
      {
        success: false,
        error: {
          code: 'JOB_FAILED',
          message: getErrorMessage(err, 'Payment reminders job failed'),
        },
      },
      500,
    );
  }
});

// POST /jobs/meal-prompts
jobs.post('/meal-prompts', async (c) => {
  try {
    const result = await runMealFeedbackPromptsJob('http');
    return c.json({
      success: true,
      message: 'Meal feedback prompts processed',
      data: result,
    });
  } catch (err: unknown) {
    return c.json(
      {
        success: false,
        error: {
          code: 'JOB_FAILED',
          message: getErrorMessage(err, 'Meal prompts job failed'),
        },
      },
      500,
    );
  }
});

// POST /jobs/release-washing-machines
jobs.post('/release-washing-machines', async (c) => {
  try {
    const result = await runWashingMachineTimerReleaseJob('http');
    return c.json({
      success: true,
      message: 'Expired washing machine timers released',
      data: result,
    });
  } catch (err: unknown) {
    return c.json(
      {
        success: false,
        error: {
          code: 'JOB_FAILED',
          message: getErrorMessage(err, 'Washing machine release failed'),
        },
      },
      500,
    );
  }
});

export default jobs;
