import { Hono } from 'hono';
import { z } from 'zod';
import type { SearchEntityType } from '@pg/types';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import { ALL_SEARCH_ENTITY_TYPES, runGlobalSearch } from '../services/search.service.js';

const search = new Hono();

const validEntityTypesSet = new Set<string>(ALL_SEARCH_ENTITY_TYPES);

const searchQuerySchema = z.object({
  q: z
    .string({ message: 'Query parameter "q" is required' })
    .trim()
    .min(2, 'Search query must be at least 2 characters')
    .max(100, 'Search query cannot exceed 100 characters'),
  types: z
    .string()
    .optional()
    .transform((raw) => {
      if (!raw || !raw.trim()) return undefined;
      return raw
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
    })
    .refine((list) => list === undefined || list.every((t) => validEntityTypesSet.has(t)), {
      message: `Invalid entity type. Allowed types: ${ALL_SEARCH_ENTITY_TYPES.join(', ')}`,
    }),
  limit: z
    .string()
    .optional()
    .transform((raw) => (raw === undefined || raw === '' ? 5 : Number(raw)))
    .refine((val) => Number.isInteger(val) && val >= 1 && val <= 10, {
      message: 'Limit must be an integer between 1 and 10',
    }),
});

// ── GET /api/v1/search ──────────────────────────────────
search.get('/', authGuard, adminOnly, async (c) => {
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
          message: firstIssue?.message ?? 'Invalid search query parameters',
        },
      },
      400,
    );
  }

  const { q, types, limit } = parsed.data;
  const result = await runGlobalSearch({
    query: q,
    types: types as SearchEntityType[] | undefined,
    limit,
  });

  return c.json({
    success: true,
    data: result,
  });
});

export default search;
