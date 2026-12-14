import { Hono, type Context } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { authGuard } from '../middleware/auth.js';
import { adminOnly } from '../middleware/roles.js';
import {
  notFound,
  badRequest,
  parseId,
  parsePagination,
  conflict,
  buildSearchRegex,
} from '../lib/routeUtils.js';
import { DailyMenu } from '../models/dailyMenu.js';
import { todayInTZ } from '../lib/dates.js';
import { writeAuditLog } from '../lib/write-audit-log.js';
import { requireFeature } from '../middleware/featureFlags.js';
import { archiveOrDelete } from '../lib/archive-or-delete.js';

const menus = new Hono();
// Menus are the mess surface: honor the mess feedback flag like meals routes do.
menus.use('*', requireFeature('messEnabled'));

// ── Schemas ─────────────────────────────────────────────
const menuMealItemSchema = z.object({
  name: z.string().min(1, 'Item name is required').max(100).trim(),
  description: z.string().max(300).trim().optional(),
  category: z.string().max(50).trim().optional(),
});

const menuDaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  meals: z.object({
    breakfast: z.array(menuMealItemSchema).optional().default([]),
    lunch: z.array(menuMealItemSchema).optional().default([]),
    dinner: z.array(menuMealItemSchema).optional().default([]),
    snacks: z.array(menuMealItemSchema).optional().default([]),
  }),
});

export function withMenuFlags<T extends { date?: string }>(menu: T) {
  const today = todayInTZ();
  const date = menu.date ?? '';
  return {
    ...menu,
    // Derived for FE badges: future/today menus are "active"
    isActive: date >= today,
  };
}

// ── GET /menus/today ────────────────────────────────────
menus.get('/today', authGuard, async (c) => {
  const today = todayInTZ();
  const menu = await DailyMenu.findOne({ date: today, archivedAt: null }).lean();
  if (!menu) return notFound(c, "Today's menu");
  return c.json({ success: true, data: withMenuFlags(menu as { date?: string }) });
});

export function buildMenuFilter(c: Context): {
  filter: Record<string, unknown>;
  empty?: boolean;
} {
  const fromDate = c.req.query('fromDate');
  const toDate = c.req.query('toDate');
  const isActive = c.req.query('isActive');
  const search = c.req.query('search');

  const filter: Record<string, unknown> = {};
  if (fromDate || toDate) {
    const dateFilter: Record<string, string> = {};
    if (fromDate) dateFilter.$gte = fromDate;
    if (toDate) dateFilter.$lte = toDate;
    filter.date = dateFilter;
  }
  // isActive is derived from date vs today (no schema field). Use PG timezone.
  if (isActive !== undefined && isActive !== '') {
    const today = todayInTZ();
    const existing = (filter.date as Record<string, string> | undefined) ?? {};
    if (isActive === 'true') {
      filter.date = {
        ...existing,
        $gte: existing.$gte && existing.$gte > today ? existing.$gte : today,
      };
    } else {
      filter.date = {
        ...existing,
        $lt: existing.$lt && existing.$lt < today ? existing.$lt : today,
      };
    }
  }
  // Search matches a YYYY-MM month range, an exact YYYY-MM-DD date, or a dish
  // name fragment across all four meal slots (breakfast/lunch/dinner/snacks).
  if (search) {
    const trimmed = search.trim();
    const monthMatch = /^(\d{4})-(\d{2})$/.exec(trimmed);
    const dayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);

    const mergeDateRange = (rangeStart: string, rangeEnd: string) => {
      const existing = (filter.date as Record<string, string> | undefined) ?? {};
      const merged: Record<string, string> = {
        ...existing,
        $gte: existing.$gte && existing.$gte > rangeStart ? existing.$gte : rangeStart,
        $lte: existing.$lte && existing.$lte < rangeEnd ? existing.$lte : rangeEnd,
      };
      filter.date = merged;
    };

    if (monthMatch) {
      const year = Number(monthMatch[1]);
      const month = Number(monthMatch[2]);
      if (month >= 1 && month <= 12) {
        const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const monthStr = String(month).padStart(2, '0');
        mergeDateRange(
          `${year}-${monthStr}-01`,
          `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`,
        );
      }
    } else if (dayMatch) {
      const parsed = Date.parse(trimmed);
      if (!Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === trimmed) {
        mergeDateRange(trimmed, trimmed);
      }
    } else {
      const searchRegex = buildSearchRegex(trimmed);
      if (searchRegex) {
        filter.$or = [
          { 'meals.breakfast.name': searchRegex },
          { 'meals.lunch.name': searchRegex },
          { 'meals.dinner.name': searchRegex },
          { 'meals.snacks.name': searchRegex },
        ];
      }
    }
  }

  return { filter };
}

// ── GET /menus ──────────────────────────────────────────
menus.get('/', authGuard, async (c) => {
  const { filter } = buildMenuFilter(c);

  const pagination = parsePagination(c);
  const { sort, order, skip, limit, page } = pagination;

  const [raw, total] = await Promise.all([
    DailyMenu.find({ ...filter, archivedAt: null })
      .sort({ [sort]: order === 'asc' ? 1 : -1 } as Record<string, 1 | -1>)
      .skip(skip)
      .limit(limit)
      .lean(),
    DailyMenu.countDocuments({ ...filter, archivedAt: null }),
  ]);

  const data = (raw as { date?: string }[]).map((m) => withMenuFlags(m));

  return c.json({
    success: true,
    data,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  });
});

// ── POST /menus ─────────────────────────────────────────
menus.post('/', authGuard, adminOnly, zValidator('json', menuDaySchema), async (c) => {
  const body = c.req.valid('json');
  const today = todayInTZ();

  if (body.date < today) {
    return c.json(
      {
        success: false,
        error: { code: 'PAST_DATE', message: 'Cannot create menus for past dates.' },
      },
      422,
    );
  }

  try {
    const menu = await DailyMenu.create(body);
    const adminUserId = (c.get('user') as { sub?: string })?.sub ?? 'system';
    await writeAuditLog({
      userId: adminUserId,
      action: 'create',
      resource: 'daily_menu',
      resourceId: String(menu._id),
      details: { date: body.date },
      ip: c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip'),
      userAgent: c.req.header('user-agent'),
    });
    return c.json({ success: true, data: withMenuFlags(menu.toObject()) }, 201);
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: number }).code === 11000
    ) {
      return conflict(c, 'A menu for this date already exists', 'DUPLICATE_MENU');
    }
    throw err;
  }
});

// ── GET /menus/:id ──────────────────────────────────────────
menus.get('/:id', authGuard, async (c) => {
  const id = c.req.param('id');
  // Support date-string lookup as well as ObjectId
  const menu = /^\d{4}-\d{2}-\d{2}$/.test(id)
    ? await DailyMenu.findOne({ date: id, archivedAt: null }).lean()
    : await DailyMenu.findById(id).lean();
  if (!menu) return notFound(c, 'Daily menu');
  return c.json({ success: true, data: withMenuFlags(menu as { date?: string }) });
});

// ── PUT /menus/:id ──────────────────────────────────────
menus.put('/:id', authGuard, adminOnly, zValidator('json', menuDaySchema), async (c) => {
  const id = c.req.param('id');
  const body = c.req.valid('json');
  const today = todayInTZ();
  const isDateParam = /^\d{4}-\d{2}-\d{2}$/.test(id);

  try {
    const adminUserId = (c.get('user') as { sub?: string })?.sub ?? 'system';
    // If param looks like a date (YYYY-MM-DD), upsert active menu by date; otherwise find by ObjectId
    if (isDateParam) {
      if (id < today) {
        return c.json(
          {
            success: false,
            error: { code: 'PAST_DATE', message: 'Cannot edit menus for past dates.' },
          },
          422,
        );
      }
      const menu = await DailyMenu.findOneAndUpdate(
        { date: id, archivedAt: null },
        { ...body, date: id, archivedAt: null },
        { upsert: true, returnDocument: 'after', runValidators: true },
      ).lean();
      await writeAuditLog({
        userId: adminUserId,
        action: 'update',
        resource: 'daily_menu',
        resourceId: String((menu as { _id?: unknown })?._id ?? id),
        details: { date: id },
        ip: c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip'),
        userAgent: c.req.header('user-agent'),
      });
      return c.json({ success: true, data: withMenuFlags(menu as { date?: string }) });
    }

    const validId = parseId(id);
    if (!validId) return badRequest(c, 'Invalid menu ID');

    const existing = await DailyMenu.findById(validId).lean();
    if (!existing) return notFound(c, 'Daily menu');

    if (existing.date < today || body.date < today) {
      return c.json(
        {
          success: false,
          error: { code: 'PAST_DATE', message: 'Cannot edit menus for past dates.' },
        },
        422,
      );
    }

    const menu = await DailyMenu.findByIdAndUpdate(validId, body, {
      returnDocument: 'after',
      runValidators: true,
    }).lean();
    if (!menu) return notFound(c, 'Daily menu');
    await writeAuditLog({
      userId: adminUserId,
      action: 'update',
      resource: 'daily_menu',
      resourceId: validId,
      details: { date: body.date },
      ip: c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip'),
      userAgent: c.req.header('user-agent'),
    });
    return c.json({ success: true, data: withMenuFlags(menu as { date?: string }) });
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: number }).code === 11000
    ) {
      return conflict(c, 'A menu for this date already exists', 'DUPLICATE_MENU');
    }
    throw err;
  }
});

// ── DELETE /menus/:id ───────────────────────────────────
menus.delete('/:id', authGuard, adminOnly, async (c) => {
  const id = c.req.param('id');
  const adminUserId = (c.get('user') as { sub?: string })?.sub ?? 'system';
  const menu = /^\d{4}-\d{2}-\d{2}$/.test(id)
    ? await DailyMenu.findOne({ date: id, archivedAt: null })
    : await DailyMenu.findById(id);
  if (!menu) return notFound(c, 'Daily menu');

  const today = todayInTZ();
  const futureDraft = menu.date > today;
  const result = await archiveOrDelete(menu, {
    everPublished: !futureDraft,
    reason: c.req.query('reason'),
    userId: adminUserId,
    resource: 'daily_menu',
    details: { date: menu.date },
    ip: c.req.header('x-forwarded-for') ?? c.req.header('x-real-ip'),
    userAgent: c.req.header('user-agent'),
  });
  return c.json({
    success: true,
    data: { message: result.archived ? 'Daily menu archived' : 'Daily menu deleted' },
  });
});

export default menus;
