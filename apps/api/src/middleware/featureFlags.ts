import type { MiddlewareHandler } from 'hono';
import { AppConfig } from '../models/appConfig.js';

export type FeatureFlagKey =
  | 'attendanceEnabled'
  | 'laundryEnabled'
  | 'messEnabled'
  | 'messFeedbackEnabled'
  | 'visitorManagementEnabled'
  | 'guardianPortalEnabled'
  | 'noticeBoardEnabled'
  | 'emergencyAlertsEnabled';

let cache: { flags: Record<FeatureFlagKey, boolean>; expires: number } | null = null;
const CACHE_MS = 30_000;

async function loadFlags(): Promise<Record<FeatureFlagKey, boolean>> {
  const now = Date.now();
  if (cache && cache.expires > now) return cache.flags;

  const config = await AppConfig.findOne().select('features').lean();
  const features = (config as { features?: Record<string, boolean> } | null)?.features ?? {};

  const flags: Record<FeatureFlagKey, boolean> = {
    attendanceEnabled: features.attendanceEnabled ?? true,
    laundryEnabled: features.laundryEnabled ?? true,
    // Existing configs predate messEnabled: preserve their combined legacy behavior.
    messEnabled: features.messEnabled ?? features.messFeedbackEnabled ?? true,
    messFeedbackEnabled: features.messFeedbackEnabled ?? true,
    visitorManagementEnabled: features.visitorManagementEnabled ?? true,
    guardianPortalEnabled: features.guardianPortalEnabled ?? true,
    noticeBoardEnabled: features.noticeBoardEnabled ?? true,
    emergencyAlertsEnabled: features.emergencyAlertsEnabled ?? true,
  };

  cache = { flags, expires: now + CACHE_MS };
  return flags;
}

/** Invalidate feature-flag cache (call after AppConfig update). */
export function invalidateFeatureFlagCache(): void {
  cache = null;
}

/**
 * Guardian-portal kill switch for guardian reads that live OUTSIDE
 * `/guardians/me/*` (invoice/payment detail, QR, leave detail, attendance,
 * electricity). Tenant and admin callers pass through untouched; a guardian
 * caller is refused with the same 403 FEATURE_DISABLED shape as
 * {@link requireFeature} when the portal flag is off. Runs after authGuard,
 * which is what sets the caller role this gate reads.
 */
export function requireGuardianPortal(): MiddlewareHandler {
  return async (c, next) => {
    const user = c.get('user');
    if (user?.role !== 'guardian') {
      return next();
    }
    const flags = await loadFlags();
    if (!flags.guardianPortalEnabled) {
      return c.json(
        {
          success: false,
          error: {
            code: 'FEATURE_DISABLED',
            message: 'Feature "guardianPortalEnabled" is disabled in app configuration.',
          },
        },
        403,
      );
    }
    return next();
  };
}

/**
 * Require an AppConfig feature flag to be enabled.
 * Returns 403 FEATURE_DISABLED when off.
 */
export function requireFeature(flag: FeatureFlagKey): MiddlewareHandler {
  return async (c, next) => {
    const flags = await loadFlags();
    if (!flags[flag]) {
      return c.json(
        {
          success: false,
          error: {
            code: 'FEATURE_DISABLED',
            message: `Feature "${flag}" is disabled in app configuration.`,
          },
        },
        403,
      );
    }
    return next();
  };
}
