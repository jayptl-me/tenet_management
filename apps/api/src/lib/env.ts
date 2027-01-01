import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().default(8000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  /**
   * Demo mode accepts the clearly invalid Indian demo phone range (+91 00XXXXXXXX)
   * and blocks every outbound WhatsApp/email/push side effect on the server.
   */
  DEMO_MODE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  /**
   * Publicly reachable API origin used for signed download links
   * (e.g. 30-day statement PDF links). Required in production.
   */
  PUBLIC_API_URL: z
    .url()
    .refine(
      (value) => {
        const protocol = new URL(value).protocol;
        return protocol === 'http:' || protocol === 'https:';
      },
      { message: 'PUBLIC_API_URL must use http: or https: protocol' },
    )
    .optional(),
  /** Admin Next.js app origin (password reset links, admin CORS). */
  FRONTEND_URL: z.url().default('http://localhost:3000'),
  /**
   * Flutter portal origin (tenant/guardian/visitor) for production CORS.
   * In development, any localhost origin is also allowed (see cors-origins.ts).
   */
  PORTAL_URL: z.url().optional(),
  /**
   * Comma-separated extra CORS origins (e.g. preview deploys).
   * Example: https://preview.example.com,https://portal-staging.example.com
   */
  CORS_EXTRA_ORIGINS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  CLOUDINARY_CLOUD_NAME: z.string().min(1).default('demo'),
  CLOUDINARY_API_KEY: z.string().min(1).default('demo'),
  CLOUDINARY_API_SECRET: z.string().min(1).default('demo'),
  RESEND_API_KEY: z.string().min(1).default('re_demo'),
  ADMIN_EMAIL: z.email().default('admin@example.com'),
  ADMIN_PASSWORD: z.string().min(8).optional(),
  ADMIN_NAME: z.string().default('PG Admin'),
  ADMIN_PHONE: z.string().default('+910000000000'),
  CHROMA_CACHE_TTL: z.coerce.number().default(86400),
  UPTIMEROBOT_API_KEY: z.string().optional(),
  CRON_SECRET: z.string().min(16, 'CRON_SECRET must be at least 16 characters').optional(),
  /**
   * Toggle in-process node-cron scheduling. Set to 'false' on multi-replica
   * deployments that trigger /api/v1/jobs/* via an external scheduler.
   */
  ENABLE_IN_PROCESS_CRON: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  RATE_LIMIT_ENABLED_IN_DEV: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  /**
   * IANA timezone for resident-facing business dates (attendance day,
   * today's menu, check-in window). Defaults to India Standard Time.
   */
  PG_TIMEZONE: z.string().min(1).default('Asia/Kolkata'),
  NTFY_BASE_URL: z.url().default('https://ntfy.sh'),
  NTFY_SELF_HOSTED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

export type Env = z.infer<typeof envSchema> & {
  ADMIN_PASSWORD: string;
  CRON_SECRET: string;
  PUBLIC_API_URL: string;
};

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsedEnv = envSchema.parse(source);

  if (parsedEnv.NODE_ENV !== 'test') {
    const adminPassword = parsedEnv.ADMIN_PASSWORD;
    if (!adminPassword || adminPassword.length < 12 || adminPassword === 'Admin@123456') {
      throw new Error(
        'ADMIN_PASSWORD must be a private value of at least 12 characters; the withdrawn public example is not allowed',
      );
    }
  }

  if (!parsedEnv.CRON_SECRET) {
    if (parsedEnv.NODE_ENV === 'production') {
      throw new Error('CRON_SECRET is required in production; no default credential is allowed');
    }
    parsedEnv.CRON_SECRET = 'dev-cron-secret-change-me-key';
    console.warn('CRON_SECRET is using the visible development default; set it before production');
  }

  if (!parsedEnv.PUBLIC_API_URL) {
    if (parsedEnv.NODE_ENV === 'production') {
      throw new Error('PUBLIC_API_URL is required in production; no default origin is allowed');
    }
    parsedEnv.PUBLIC_API_URL = `http://localhost:${parsedEnv.PORT}`;
  } else {
    parsedEnv.PUBLIC_API_URL = new URL(parsedEnv.PUBLIC_API_URL).origin;
  }

  return parsedEnv as Env;
}

export const env = parseEnv(process.env);
