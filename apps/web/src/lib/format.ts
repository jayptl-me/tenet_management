export interface FormatCurrencyOptions {
  fallback?: string;
}

export function formatCurrency(
  value: number | null | undefined,
  options?: FormatCurrencyOptions,
): string {
  const fallback = options?.fallback ?? '₹0';
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  try {
    return `₹${value.toLocaleString('en-IN')}`;
  } catch {
    return `₹${value}`;
  }
}

const DEFAULT_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
};

export interface FormatDateOptions {
  fallback?: string;
  invalidFallback?: string | 'raw';
  localeOptions?: Intl.DateTimeFormatOptions | null;
  localMidnight?: boolean;
}

export function formatDate(
  value: Date | string | null | undefined,
  options?: FormatDateOptions,
): string {
  const fallback = options?.fallback ?? '—';
  if (value == null || value === '') return fallback;

  const invalidResult =
    options?.invalidFallback === 'raw' ? String(value) : (options?.invalidFallback ?? fallback);

  try {
    const parsed =
      value instanceof Date
        ? value
        : new Date(options?.localMidnight ? `${value.slice(0, 10)}T00:00:00` : value);

    if (Number.isNaN(parsed.getTime())) return invalidResult;

    if (options?.localeOptions === null) {
      return parsed.toLocaleDateString('en-IN');
    }

    return parsed.toLocaleDateString('en-IN', options?.localeOptions ?? DEFAULT_DATE_OPTIONS);
  } catch {
    return invalidResult;
  }
}

const DEFAULT_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
};

export interface FormatDateTimeOptions {
  fallback?: string;
  invalidFallback?: string | 'raw';
  localeOptions?: Intl.DateTimeFormatOptions | null;
}

export function formatDateTime(
  value: Date | string | null | undefined,
  options?: FormatDateTimeOptions,
): string {
  const fallback = options?.fallback ?? '—';
  if (value == null || value === '') return fallback;

  const invalidResult =
    options?.invalidFallback === 'raw' ? String(value) : (options?.invalidFallback ?? fallback);

  try {
    const parsed = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(parsed.getTime())) return invalidResult;

    if (options?.localeOptions === null) {
      return parsed.toLocaleString('en-IN');
    }

    return parsed.toLocaleString('en-IN', options?.localeOptions ?? DEFAULT_DATE_TIME_OPTIONS);
  } catch {
    return invalidResult;
  }
}

export function formatMonthLabel(month: unknown): string {
  if (typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month)) return month ? String(month) : '-';
  const [year, mon] = month.split('-').map(Number);
  return new Date(Date.UTC(year, mon - 1, 1)).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function humanizeMonthText(value: unknown): string {
  if (value == null) return '-';
  return String(value).replace(/\b(20\d{2}-\d{2})\b/g, (month) => formatMonthLabel(month));
}

export function formatDateLabel(value: unknown): string {
  if (typeof value !== 'string' || value.length < 8) return value ? String(value) : '-';
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
