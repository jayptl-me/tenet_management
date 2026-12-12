import {
  DEFAULT_REGIONAL_PROFILE,
  formatCurrencyAmount,
  formatRegionalDate,
  formatRegionalMonth,
  resolveRegionalProfile,
  type IRegionalProfile,
} from '@pg/types';

/** Product copy money using active regional locale and currency, omitting .00 for whole numbers. */
export function formatMoney(value: unknown, profile?: Partial<IRegionalProfile> | null): string {
  return formatCurrencyAmount(value, profile);
}

/** Product copy money: rupee sign, Indian digit grouping, no false paise (default IN profile). */
export function formatMoneyINR(value: unknown): string {
  return formatCurrencyAmount(value, DEFAULT_REGIONAL_PROFILE);
}

/** Product copy date: 02 Dec 2026 (or regional locale equivalent). Date-only values never shift by timezone. */
export function formatHumanDate(
  value: unknown,
  profile?: Partial<IRegionalProfile> | null,
): string {
  if (!profile) {
    // Preserve exact default '02 Dec 2026' format when no non-IN profile is passed
    return formatRegionalDate(value, { ...DEFAULT_REGIONAL_PROFILE, locale: 'en-GB' });
  }
  const resolved = resolveRegionalProfile(profile);
  const locale = resolved.countryCode === 'IN' ? 'en-GB' : resolved.locale;
  return formatRegionalDate(value, { ...resolved, locale });
}

/** Product copy month: December 2026 (or regional locale equivalent). */
export function formatHumanMonth(
  value: unknown,
  profile?: Partial<IRegionalProfile> | null,
): string {
  const text = String(value ?? '');
  if (!/^\d{4}-\d{2}$/.test(text)) return text;
  return formatRegionalMonth(text, profile);
}
