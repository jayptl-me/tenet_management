import {
  formatCurrencyAmount,
  formatRegionalDate,
  formatRegionalMonth,
  getCurrencySymbol,
  type IRegionalProfile,
} from '@pg/types';
import { getActiveRegionalProfile } from '@/lib/regional';

export interface FormatCurrencyOptions {
  fallback?: string;
  profile?: Partial<IRegionalProfile> | null;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

export function formatCurrency(amount: unknown, options?: FormatCurrencyOptions): string {
  const profile = options?.profile ?? getActiveRegionalProfile();
  const isMissing =
    amount == null ||
    amount === '' ||
    (typeof amount !== 'number' && typeof amount !== 'string') ||
    !Number.isFinite(Number(amount));

  if (isMissing) {
    if (options?.fallback !== undefined) return options.fallback;
    return formatCurrencyAmount(0, profile, {
      minimumFractionDigits: options?.minimumFractionDigits,
      maximumFractionDigits: options?.maximumFractionDigits,
    });
  }

  return formatCurrencyAmount(Number(amount), profile, {
    minimumFractionDigits: options?.minimumFractionDigits,
    maximumFractionDigits: options?.maximumFractionDigits,
  });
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
  profile?: Partial<IRegionalProfile> | null;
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

    const locale = (options?.profile?.locale ? options.profile : getActiveRegionalProfile()).locale;

    if (options?.localeOptions === null) {
      return parsed.toLocaleDateString(locale);
    }

    return parsed.toLocaleDateString(locale, options?.localeOptions ?? DEFAULT_DATE_OPTIONS);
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
  profile?: Partial<IRegionalProfile> | null;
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

    const locale = (options?.profile?.locale ? options.profile : getActiveRegionalProfile()).locale;

    if (options?.localeOptions === null) {
      return parsed.toLocaleString(locale);
    }

    return parsed.toLocaleString(locale, options?.localeOptions ?? DEFAULT_DATE_TIME_OPTIONS);
  } catch {
    return invalidResult;
  }
}

export function formatNumber(
  value: unknown,
  options?: Intl.NumberFormatOptions & { profile?: Partial<IRegionalProfile> | null },
): string {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return '--';
  const { profile, ...intlOpts } = options ?? {};
  const active = profile?.locale ? profile : getActiveRegionalProfile();
  try {
    return new Intl.NumberFormat(active.locale, intlOpts).format(numeric);
  } catch {
    return numeric.toLocaleString();
  }
}

export function getActiveCurrencySymbol(profile?: Partial<IRegionalProfile> | null): string {
  return getCurrencySymbol(profile ?? getActiveRegionalProfile());
}

/** Compact currency formatter for charts and KPI headers (e.g. ₹1.2L in IN, $120K in US). */
export function formatCompactCurrency(
  value: unknown,
  profile?: Partial<IRegionalProfile> | null,
): string {
  const n = Number(value);
  const active = profile?.currency ? profile : getActiveRegionalProfile();
  const sym = getCurrencySymbol(active);
  if (!Number.isFinite(n)) return `${sym}0`;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (active.countryCode === 'IN') {
    if (abs >= 1_00_000) return `${sign}${sym}${(abs / 1_00_000).toFixed(1)}L`;
    if (abs >= 1_000) return `${sign}${sym}${Math.round(abs / 1_000)}K`;
    return `${sign}${sym}${Math.round(abs)}`;
  }
  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${sym}${Math.round(abs / 1_000)}K`;
  return `${sign}${sym}${Math.round(abs)}`;
}

export function formatMonthLabel(
  month: unknown,
  profile?: Partial<IRegionalProfile> | null,
): string {
  if (typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month)) return month ? String(month) : '-';
  return formatRegionalMonth(month, profile ?? getActiveRegionalProfile());
}

export function humanizeMonthText(
  value: unknown,
  profile?: Partial<IRegionalProfile> | null,
): string {
  if (value == null) return '-';
  return String(value).replace(/\b(20\d{2}-\d{2})\b/g, (month) => formatMonthLabel(month, profile));
}

export function formatDateLabel(
  value: unknown,
  profile?: Partial<IRegionalProfile> | null,
): string {
  if (typeof value !== 'string' || value.length < 8) return value ? String(value) : '-';
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return String(value);
  return formatRegionalDate(value, profile ?? getActiveRegionalProfile());
}

export function formatDateTimeLabel(
  value: unknown,
  profile?: Partial<IRegionalProfile> | null,
): string {
  if (!value) return '-';
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return String(value);
  const active = profile?.locale ? profile : getActiveRegionalProfile();
  try {
    return new Intl.DateTimeFormat(active.locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}
