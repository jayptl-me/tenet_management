/**
 * Timezone-aware date helpers for PG business logic.
 *
 * The product operates in India (IST). Server hosts (e.g. Render) run in UTC,
 * so `new Date().toISOString().slice(0, 10)` and `getHours()` drift from the
 * resident-facing calendar day: IST early morning resolves to the previous UTC
 * date and hour-window checks shift by 5.5 hours.
 *
 * All "business day" logic (attendance date, today's menu, check-in window,
 * dashboard day buckets) must use these helpers instead of raw UTC methods.
 */
import { env } from './env.js';
import { ValidationError } from './errors.js';

/** IANA timezone for PG operations. Configurable via PG_TIMEZONE env. */
export const PG_TIMEZONE = env.PG_TIMEZONE;

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: PG_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const hourFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: PG_TIMEZONE,
  hour: '2-digit',
  hour12: false,
});

const monthFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: PG_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
});

/** Returns the YYYY-MM-DD calendar date for the given instant in PG timezone. */
export function dateStringInTZ(date: Date = new Date()): string {
  // en-CA locale formats as YYYY-MM-DD
  return dateFormatter.format(date);
}

/** Returns today's YYYY-MM-DD in PG timezone. */
export function todayInTZ(): string {
  return dateStringInTZ(new Date());
}

/** Returns the current hour (0-23) in PG timezone. */
export function currentHourInTZ(): number {
  // en-GB hour12:false yields "00".."23"; Intl may emit "24" for midnight in
  // some engines, normalize to 0.
  const hour = Number(hourFormatter.format(new Date()));
  return hour === 24 ? 0 : hour;
}

/** Returns the YYYY-MM month string for the given instant in PG timezone. */
export function monthStringInTZ(date: Date = new Date()): string {
  return monthFormatter.format(date);
}

const offsetProbeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: PG_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

/** Millisecond offset of PG_TIMEZONE from UTC at the given instant. */
function tzOffsetMs(at: Date): number {
  const parts = offsetProbeFormatter.formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const hourRaw = get('hour');
  const asUTC = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    hourRaw === 24 ? 0 : hourRaw,
    get('minute'),
    get('second'),
  );
  return asUTC - at.getTime();
}

/**
 * Interprets a wall-clock date + time in PG timezone and returns the Date instant.
 * `timeStr` accepts HH:mm or HH:mm:ss. Returns null on malformed input.
 */
export function makeDateInTZ(dateStr: string, timeStr: string): Date | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const timeMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr);
  if (!dateMatch || !timeMatch) return null;

  const utcGuess = Date.UTC(
    Number(dateMatch[1]),
    Number(dateMatch[2]) - 1,
    Number(dateMatch[3]),
    Number(timeMatch[1]),
    Number(timeMatch[2]),
    Number(timeMatch[3] ?? 0),
  );
  // Adjust the naive-UTC guess by the zone offset at that instant. IST has no
  // DST so a single pass is exact; zones with DST are within one transition.
  const offset = tzOffsetMs(new Date(utcGuess));
  return new Date(utcGuess - offset);
}

/** Adds a signed number of calendar months to a YYYY-MM month key. */
export function addMonthsToMonthKey(monthKey: string, delta: number): string {
  const [yearRaw, monthRaw] = monthKey.split('-').map(Number);
  const year = yearRaw ?? 1970;
  const monthIndex = (monthRaw ?? 1) - 1 + delta;
  const resultYear = year + Math.floor(monthIndex / 12);
  const resultMonth = (((monthIndex % 12) + 12) % 12) + 1;
  return `${resultYear}-${String(resultMonth).padStart(2, '0')}`;
}

/** Returns count month keys ending in the current business month in PG timezone. */
export function monthKeysEndingInTZ(count: number, at: Date = new Date()): string[] {
  const end = monthStringInTZ(at);
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) keys.push(addMonthsToMonthKey(end, -i));
  return keys;
}

/**
 * True only after the due date's business calendar day has ended in PG timezone.
 * A due date of the 5th is current for the whole 5th and becomes overdue on the 6th.
 */
/** Whole business-calendar days from `earlier` to `later` in PG timezone. */
export function businessDateDiffInDays(later: Date, earlier: Date): number {
  const laterKey = dateStringInTZ(later);
  const earlierKey = dateStringInTZ(earlier);
  const laterMs = Date.parse(`${laterKey}T00:00:00.000Z`);
  const earlierMs = Date.parse(`${earlierKey}T00:00:00.000Z`);
  return Math.round((laterMs - earlierMs) / (24 * 60 * 60 * 1000));
}

export function isBusinessDatePastInTZ(
  dueDate: Date | string | null | undefined,
  at: Date = new Date(),
): boolean {
  if (dueDate == null) return false;
  const due = dueDate instanceof Date ? dueDate : new Date(dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return dateStringInTZ(due) < dateStringInTZ(at);
}

/** Instant at which the current business day starts in PG timezone. */
export function startOfTodayInTZ(at: Date = new Date()): Date {
  return makeDateInTZ(dateStringInTZ(at), '00:00:00') ?? at;
}

export interface DateRangeFilter {
  $gte?: Date;
  $lt?: Date;
  $lte?: Date;
}

const YMD_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_DATETIME_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}:?\d{2})?$/;

function parseStrictCalendarDate(
  value: string,
): { year: number; month: number; day: number } | null {
  const match = YMD_DATE_REGEX.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function nextCalendarDate(year: number, month: number, day: number): string {
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return `${String(next.getUTCFullYear()).padStart(4, '0')}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
}

function invalidDateRangeError(field: 'fromDate' | 'toDate'): ValidationError {
  return new ValidationError(
    `Invalid ${field}: expected a valid YYYY-MM-DD date or ISO-8601 timestamp`,
    { [field]: ['Invalid date'] },
  );
}

function parseDateBound(
  raw: string,
  field: 'fromDate' | 'toDate',
  kind: 'start' | 'end',
): { date: Date; exclusive: boolean } {
  if (YMD_DATE_REGEX.test(raw)) {
    const cal = parseStrictCalendarDate(raw);
    if (!cal) throw invalidDateRangeError(field);

    if (kind === 'start') {
      const start = makeDateInTZ(raw, '00:00:00');
      if (!start || Number.isNaN(start.getTime())) throw invalidDateRangeError(field);
      return { date: start, exclusive: false };
    }

    const nextDay = nextCalendarDate(cal.year, cal.month, cal.day);
    const endExclusive = makeDateInTZ(nextDay, '00:00:00');
    if (!endExclusive || Number.isNaN(endExclusive.getTime())) throw invalidDateRangeError(field);
    return { date: endExclusive, exclusive: true };
  }

  const isoMatch = ISO_DATETIME_REGEX.exec(raw);
  if (!isoMatch) throw invalidDateRangeError(field);

  const yearStr = isoMatch[1]!;
  const monthStr = isoMatch[2]!;
  const dayStr = isoMatch[3]!;
  const hourStr = isoMatch[4]!;
  const minuteStr = isoMatch[5]!;
  const secondStr = isoMatch[6] ?? '00';
  const fracStr = isoMatch[7];
  const tzSuffix = isoMatch[8];

  const datePart = `${yearStr}-${monthStr}-${dayStr}`;
  if (!parseStrictCalendarDate(datePart)) throw invalidDateRangeError(field);

  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  const second = Number(secondStr);
  if (hour > 23 || minute > 59 || second > 59) throw invalidDateRangeError(field);

  if (tzSuffix) {
    let normalized = raw;
    if (tzSuffix !== 'Z') {
      const digits = tzSuffix.slice(1).replace(':', '');
      const offHour = Number(digits.slice(0, 2));
      const offMin = Number(digits.slice(2, 4));
      if (offHour > 23 || offMin > 59) throw invalidDateRangeError(field);
      if (!tzSuffix.includes(':')) {
        normalized = `${raw.slice(0, -tzSuffix.length)}${tzSuffix[0]}${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
      }
    }
    const parsed = new Date(normalized);
    if (Number.isNaN(parsed.getTime())) throw invalidDateRangeError(field);
    return { date: parsed, exclusive: false };
  }

  const base = makeDateInTZ(datePart, `${hourStr}:${minuteStr}:${secondStr}`);
  if (!base || Number.isNaN(base.getTime())) throw invalidDateRangeError(field);
  const ms = fracStr ? Number(fracStr.slice(0, 3).padEnd(3, '0')) : 0;
  return { date: new Date(base.getTime() + ms), exclusive: false };
}

/**
 * Parses optional `fromDate` and `toDate` query strings into an index-friendly
 * MongoDB timestamp range filter in `PG_TIMEZONE`.
 *
 * - Date-only `YYYY-MM-DD` values expand to the full business day in `PG_TIMEZONE`
 *   (`$gte` at 00:00:00.000 and `$lt` at the next calendar day's 00:00:00.000).
 * - Full ISO-8601 datetime strings preserve their explicit time component
 *   (`$gte` / `$lte`).
 * - Throws `ValidationError` (400) on malformed dates or inverted ranges.
 */
export function parseDateRangeInTZ(
  fromDate?: string | null,
  toDate?: string | null,
): DateRangeFilter | null {
  const from = typeof fromDate === 'string' ? fromDate.trim() : '';
  const to = typeof toDate === 'string' ? toDate.trim() : '';
  if (!from && !to) return null;

  const fromBound = from ? parseDateBound(from, 'fromDate', 'start') : null;
  const toBound = to ? parseDateBound(to, 'toDate', 'end') : null;

  if (fromBound && toBound) {
    const inverted = toBound.exclusive
      ? fromBound.date.getTime() >= toBound.date.getTime()
      : fromBound.date.getTime() > toBound.date.getTime();
    if (inverted) {
      throw new ValidationError('fromDate must be on or before toDate', {
        fromDate: ['Must be on or before toDate'],
      });
    }
  }

  const filter: DateRangeFilter = {};
  if (fromBound) filter.$gte = fromBound.date;
  if (toBound) {
    if (toBound.exclusive) {
      filter.$lt = toBound.date;
    } else {
      filter.$lte = toBound.date;
    }
  }
  return filter;
}
