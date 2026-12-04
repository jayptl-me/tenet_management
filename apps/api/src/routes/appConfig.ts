import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { AppConfig, DEFAULT_AMENITY_DEFINITIONS } from '../models/appConfig.js';
import { Floor } from '../models/floor.js';
import { Room } from '../models/room.js';
import { ServiceStatus } from '../models/serviceStatus.js';
import { verifyAccessToken } from '../lib/jwt.js';
import chroma from 'chroma-js';

const appConfig = new Hono();

async function getReferencedAmenityKeys(): Promise<Set<string>> {
  const [floorKeys, roomKeys, serviceKeys] = await Promise.all([
    Floor.distinct('amenityCounts.amenityKey', { archivedAt: null }),
    Room.distinct('roomAmenities.amenityKey'),
    ServiceStatus.distinct('serviceType', { archivedAt: null }),
  ]);
  return new Set(
    [...floorKeys, ...roomKeys, ...serviceKeys].filter(
      (key): key is string => typeof key === 'string' && key.length > 0,
    ),
  );
}

async function validateAmenityDefinitionLifecycle(
  incoming: Array<{
    key: string;
    isPerFloor?: boolean;
    isArchived?: boolean;
  }>,
): Promise<string | null> {
  const existingConfig = await AppConfig.findOne().select('amenityDefinitions').lean();
  const previous = existingConfig?.amenityDefinitions ?? [];
  if (previous.length === 0) return null;

  const referenced = await getReferencedAmenityKeys();
  if (referenced.size === 0) return null;

  const incomingByKey = new Map(incoming.map((definition) => [definition.key, definition]));
  for (const prior of previous) {
    if (!referenced.has(prior.key)) continue;
    const next = incomingByKey.get(prior.key);
    if (!next) {
      return `Cannot delete ${prior.key} because existing floors, rooms, or service records use it. Archive it instead.`;
    }
    const nextIsPerFloor = next.isPerFloor ?? true;
    if (nextIsPerFloor !== prior.isPerFloor) {
      return `Cannot change ${prior.key} between floor-level and room-level while existing records use it. Archive it and create a replacement instead.`;
    }
  }
  return null;
}

// ── Schemas ─────────────────────────────────────────────
const appConfigUpdateSchema = z.object({
  pgName: z
    .string()
    .min(1, 'PG name is required')
    .max(100, 'PG name cannot exceed 100 characters')
    .optional(),
  tagline: z.string().max(200, 'Tagline cannot exceed 200 characters').optional(),
  logoUrl: z.string().optional(),
  heroImageUrl: z.string().optional(),
  address: z
    .object({
      line1: z.string().min(1),
      line2: z.string().optional(),
      city: z.string().min(1),
      state: z.string().min(1),
      pincode: z.string().min(1),
    })
    .optional(),
  // FE form state uses ''; treat empty as omitted optional
  phone: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z
      .string()
      .regex(/^\+91[6-9]\d{9}$/, 'Invalid Indian phone number')
      .optional(),
  ),
  email: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().email('Invalid email').optional(),
  ),
  upiId: z.string().optional(),
  upiPayeeName: z.string().optional(),
  socialLinks: z
    .object({
      facebook: z.string().optional(),
      instagram: z.string().optional(),
      whatsapp: z.string().optional(),
      youtube: z.string().optional(),
    })
    .optional(),
  googleMapsEmbedUrl: z.string().optional(),
  amenities: z.array(z.string()).optional(),
  roomPricing: z
    .object({
      sharing2: z.number().min(0),
      sharing3: z.number().min(0),
      sharing4: z.number().min(0),
    })
    .optional(),
  primaryColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid hex color')
    .optional(),
  primaryColorLight: z.string().optional(),
  primaryColorDark: z.string().optional(),
  landingHeroHeadline: z.string().max(200, 'Headline too long').optional(),
  landingHeroSubline: z.string().max(500, 'Subline too long').optional(),
  testimonials: z
    .array(
      z.object({
        name: z.string().min(1),
        occupation: z.string().optional(),
        rating: z.number().min(1).max(5),
        quote: z.string().min(1).max(500),
      }),
    )
    .optional(),
  termsAndConditions: z.string().max(10000).optional(),
  attendanceGeofence: z
    .object({
      latitude: z.number().min(-90).max(90).optional(),
      longitude: z.number().min(-180).max(180).optional(),
      radiusMeters: z.number().int().min(25).max(5000).optional(),
      maxAccuracyMeters: z.number().int().min(10).max(1000).optional(),
    })
    .optional(),
  features: z
    .object({
      attendanceEnabled: z.boolean().optional(),
      laundryEnabled: z.boolean().optional(),
      messEnabled: z.boolean().optional(),
      messFeedbackEnabled: z.boolean().optional(),
      visitorManagementEnabled: z.boolean().optional(),
      guardianPortalEnabled: z.boolean().optional(),
      noticeBoardEnabled: z.boolean().optional(),
      emergencyAlertsEnabled: z.boolean().optional(),
    })
    .optional(),
  theme: z
    .object({
      preset: z.enum(['clay', 'brutalist', 'neumorphic', 'soft-ui', 'saas', 'custom']).optional(),
      mode: z.enum(['light', 'dark']).optional(),
      brandColor: z
        .string()
        .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid hex color')
        .optional(),
      customTokens: z.record(z.string(), z.string()).optional(),
      fonts: z
        .object({
          display: z.string().optional(),
          body: z.string().optional(),
          mono: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
  // Admin settings fields previously stripped by Zod — must persist for FE settings UI
  gstNumber: z.string().max(20).optional(),
  panNumber: z.string().max(20).optional(),
  amenityDefinitions: z
    .array(
      z.object({
        key: z
          .string()
          .min(1)
          .regex(/^[a-z][a-z0-9_]*$/, 'Key must be lowercase alphanumeric with underscores'),
        label: z.string().min(1).max(50),
        icon: z.string().min(1),
        category: z.enum(['essential', 'appliance', 'furnishing', 'other']),
        showAsStatusLabel: z.boolean().optional().default(false),
        isPerFloor: z.boolean().optional().default(true),
        isArchived: z.boolean().optional().default(false),
        maxPerFloor: z.number().int().min(0).max(10).optional(),
        applicableComplaintCategories: z.array(z.string()).optional(),
      }),
    )
    .optional(),
});

// ── GET /app-config ─────────────────────────────────────
appConfig.get('/', async (c) => {
  const config = await AppConfig.findOne().lean();

  if (!config) {
    return c.json({
      success: true,
      data: { pgName: 'PG Management', amenityDefinitions: DEFAULT_AMENITY_DEFINITIONS },
    });
  }

  const data = { ...(config as unknown as Record<string, unknown>) };

  const rawDefs = (data.amenityDefinitions as unknown[]) ?? [];
  if (rawDefs.length === 0) {
    data.amenityDefinitions = DEFAULT_AMENITY_DEFINITIONS;
  }

  // Public callers: hide tax IDs. Admin JWT: return full settings (GST/PAN).
  let isAdmin = false;
  const authHeader = c.req.header('Authorization');
  if (authHeader?.startsWith('Bearer ')) {
    try {
      const payload = await verifyAccessToken(authHeader.slice(7));
      isAdmin = payload.role === 'admin';
    } catch {
      isAdmin = false;
    }
  }
  if (!isAdmin) {
    delete data.gstNumber;
    delete data.panNumber;
    delete data.attendanceGeofence;
  }

  return c.json({ success: true, data });
});

// ── PUT /app-config ─────────────────────────────────────
appConfig.put('/', authGuard, adminOnly, zValidator('json', appConfigUpdateSchema), async (c) => {
  const body = c.req.valid('json');

  if (body.amenityDefinitions) {
    const lifecycleError = await validateAmenityDefinitionLifecycle(body.amenityDefinitions);
    if (lifecycleError) {
      return c.json(
        {
          success: false,
          error: { code: 'AMENITY_IN_USE', message: lifecycleError },
        },
        409,
      );
    }
  }

  if (body.theme?.brandColor) {
    const brandHex = body.theme.brandColor;
    const scale = chroma
      .scale([chroma(brandHex).brighten(2.5).hex(), brandHex, chroma(brandHex).darken(2.5).hex()])
      .mode('lch')
      .colors(11);

    const levels = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];
    const customTokens: Record<string, string> = body.theme.customTokens || {};
    levels.forEach((level, index) => {
      customTokens[`--color-brand-${level}`] = scale[index] || brandHex;
    });
    body.theme.customTokens = customTokens;
  }

  const config = await AppConfig.findOneAndUpdate(
    {}, // empty filter matches the singleton doc
    body,
    {
      upsert: true,
      returnDocument: 'after',
      runValidators: true,
    },
  ).lean();

  // Feature-flag middleware caches flags for 30s — bust on admin update
  const { invalidateFeatureFlagCache } = await import('../middleware/featureFlags.js');
  invalidateFeatureFlagCache();

  // Audit trail for configuration and feature flag adjustments
  try {
    const { writeAuditLog } = await import('../lib/write-audit-log.js');
    const adminId = c.get('user').sub;
    await writeAuditLog({
      userId: adminId,
      action: 'settings_change',
      resource: 'settings',
      resourceId: 'singleton',
      details: {
        updatedFields: Object.keys(body),
        themePreset: body.theme?.preset,
        features: body.features,
      },
    });
  } catch {
    // Non-fatal
  }

  return c.json({ success: true, data: config });
});

export default appConfig;
