import {
  formatCurrencyAmount,
  formatRegionalDate,
  formatRegionalMonth,
  getCurrencySymbol,
  type IRegionalProfile,
} from '@pg/types';
import { getActiveRegionalProfile } from '@/lib/regional';

export function formatCurrency(
  amount: unknown,
  options?: {
    profile?: Partial<IRegionalProfile> | null;
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
  },
): string {
  const profile = options?.profile ?? getActiveRegionalProfile();
  return formatCurrencyAmount(amount == null ? 0 : amount, profile, {
    minimumFractionDigits: options?.minimumFractionDigits,
    maximumFractionDigits: options?.maximumFractionDigits,
  });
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

/**
 * Today as YYYY-MM-DD on the browser's calendar. Not `toISOString()`, which is
 * the UTC day: yesterday in India from 00:00 to 05:30.
 */
export function localTodayYmd(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}
