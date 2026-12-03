const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const SHORT_MONTH_NAMES = MONTH_NAMES.map((month) => month.slice(0, 3));

/** Product copy money: rupee sign, Indian digit grouping, no false paise. */
export function formatMoneyINR(value: unknown): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '₹--';
  const rounded = Math.round(amount * 100) / 100;
  const hasPaise = Math.abs(rounded % 1) > 0.001;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: hasPaise ? 2 : 0,
    maximumFractionDigits: hasPaise ? 2 : 0,
  })}`;
}

/** Product copy date: 02 Dec 2026. Date-only business values never shift by timezone. */
export function formatHumanDate(value: unknown): string {
  if (typeof value === 'string') {
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (dateOnly) {
      const month = Number(dateOnly[2]);
      return `${dateOnly[3]} ${SHORT_MONTH_NAMES[month - 1] ?? dateOnly[2]} ${dateOnly[1]}`;
    }
  }
  const date = value instanceof Date ? value : new Date(String(value ?? ''));
  if (Number.isNaN(date.getTime())) return String(value ?? '--');
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).formatToParts(date);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value ?? '';
  return `${part('day')} ${part('month')} ${part('year')}`;
}

/** Product copy month: December 2026. */
export function formatHumanMonth(value: unknown): string {
  const text = String(value ?? '');
  const match = /^(\d{4})-(\d{2})$/.exec(text);
  if (!match) return text;
  const month = Number(match[2]);
  return `${MONTH_NAMES[month - 1] ?? match[2]} ${match[1]}`;
}
