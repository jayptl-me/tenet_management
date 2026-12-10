import { Hono } from 'hono';
import { z } from 'zod';
import type { SearchEntityType } from '@pg/types';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { generalLimiter } from '../middleware/rateLimiter.js';
import {
  ALL_SEARCH_ENTITY_TYPES,
  searchOperationalRecords,
} from '../services/search.service.js';

const search = new Hono();

const validEntityTypes = new Set<string>(ALL_SEARCH_ENTITY_TYPES);

const searchQuerySchema = z.object({
  q: z
    .string({ required_error: 'Search query "q" is required' })
    .transform((val) => val.trim())
    .refine((val) => val.length >= 2, {
      message: 'Search query must be at least 2 characters',
    })
    .refine((val) => val.length <= 100, {
      message: 'Search query must be at most 100 characters',
    }),
  types: z
    .string()
    .optional()
    .transform((val) => {
      if (!val || !val.trim()) return undefined;
      return val
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
    })
    .refine(
      (list) => list === undefined || list.every((item) => validEntityTypes.has(item)),
      {
        message: `Invalid entity type. Allowed values: ${ALL_SEARCH_ENTITY_TYPES.join(', ')}`,
      },
    ),
  limit: z
    .string()
    .optional()
    .transform((val) => {
      if (val === undefined || val === '') return 5;
      return Number(val);
    })
    .refine((n) => Number.isInteger(n) && n >= 1 && n <= 10, {
      message: 'Limit must be an integer between 1 and 10',
    }),
});

// ── GET /api/v1/search ──────────────────────────────────
search.get('/', authGuard, adminOnly, generalLimiter, async (c) => {
  const parsed = searchQuerySchema.safeParse({
    q: c.req.query('q'),
    types: c.req.query('types'),
    limit: c.req.query('limit'),
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return c.json(
      {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: firstIssue?.message ?? 'Invalid search parameters',
          details: parsed.error.flatten().fieldErrors,
        },
      },
      400,
    );
  }

  const { q, types, limit } = parsed.data;
  const data = await searchOperationalRecords({
    q,
    types: types as SearchEntityType[] | undefined,
    limit,
  });

  return c.json({
    success: true,
    data,
  });
});

export default search;
