export type RegionalPresetKey = 'IN' | 'US' | 'GB' | 'INTL';

export type PhoneValidationMode = 'country' | 'e164';

export type PaymentRailType = 'upi' | 'bank_transfer' | 'payment_link';

export type IdentityDocType =
  | 'aadhaar'
  | 'passport'
  | 'voter_id'
  | 'driving_license'
  | 'national_id'
  | 'residence_permit'
  | 'ssn_last4';

export interface ITaxIdLabels {
  primary: string;
  secondary: string;
}

export interface ILocalAuthorityConfig {
  label: string;
  authorityName: string;
  statutoryNote: string;
}

export interface IRegionalProfile {
  preset?: RegionalPresetKey;
  countryCode: string;
  locale: string;
  currency: string;
  callingCode: string;
  phoneValidationMode: PhoneValidationMode;
  postalCodeLabel: string;
  postalCodePattern: string;
  postalCodePlaceholder?: string;
  taxIdLabels: ITaxIdLabels;
  allowedIdentityDocTypes: IdentityDocType[];
  defaultIdentityDocType: IdentityDocType;
  localAuthority: ILocalAuthorityConfig;
}

export interface IPaymentRailConfig {
  type: PaymentRailType;
  upiEnabled: boolean;
  bankAccountName?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankRoutingCode?: string;
  bankRoutingLabel?: string;
  bankIban?: string;
  paymentLinkUrl?: string;
  paymentInstructions?: string;
}

export const ALL_IDENTITY_DOC_TYPES: readonly IdentityDocType[] = [
  'aadhaar',
  'passport',
  'voter_id',
  'driving_license',
  'national_id',
  'residence_permit',
  'ssn_last4',
] as const;

export const IDENTITY_DOC_LABELS: Record<IdentityDocType, string> = {
  aadhaar: 'Masked Aadhaar Card',
  passport: 'Passport',
  voter_id: 'Voter ID',
  driving_license: 'Driving License',
  national_id: 'National ID',
  residence_permit: 'Residence Permit',
  ssn_last4: 'SSN (Last 4)',
};

export function getIdentityDocLabel(docType: string): string {
  return IDENTITY_DOC_LABELS[docType as IdentityDocType] ?? docType.replace(/_/g, ' ');
}

export const REGIONAL_PRESETS: Record<RegionalPresetKey, IRegionalProfile> = {
  IN: {
    preset: 'IN',
    countryCode: 'IN',
    locale: 'en-IN',
    currency: 'INR',
    callingCode: '+91',
    phoneValidationMode: 'country',
    postalCodeLabel: 'PIN Code',
    postalCodePattern: '^\\d{6}$',
    postalCodePlaceholder: '560001',
    taxIdLabels: {
      primary: 'GST Number',
      secondary: 'PAN Number',
    },
    allowedIdentityDocTypes: ['aadhaar', 'passport', 'voter_id', 'driving_license'],
    defaultIdentityDocType: 'aadhaar',
    localAuthority: {
      label: 'Local Police Jurisdiction',
      authorityName: '',
      statutoryNote:
        'For Mandatory Police Submission (Under Sec 223 BNS & State Police Tenant Directives)',
    },
  },
  US: {
    preset: 'US',
    countryCode: 'US',
    locale: 'en-US',
    currency: 'USD',
    callingCode: '+1',
    phoneValidationMode: 'e164',
    postalCodeLabel: 'ZIP Code',
    postalCodePattern: '^\\d{5}(-\\d{4})?$',
    postalCodePlaceholder: '94107',
    taxIdLabels: {
      primary: 'EIN / Tax ID',
      secondary: 'State Tax ID',
    },
    allowedIdentityDocTypes: ['driving_license', 'passport', 'national_id', 'residence_permit'],
    defaultIdentityDocType: 'driving_license',
    localAuthority: {
      label: 'Local Authority',
      authorityName: '',
      statutoryNote: 'Resident Registration & Verification Record',
    },
  },
  GB: {
    preset: 'GB',
    countryCode: 'GB',
    locale: 'en-GB',
    currency: 'GBP',
    callingCode: '+44',
    phoneValidationMode: 'e164',
    postalCodeLabel: 'Postcode',
    postalCodePattern: '^[A-Za-z]{1,2}\\d[A-Za-z\\d]?\\s?\\d[A-Za-z]{2}$',
    postalCodePlaceholder: 'SW1A 1AA',
    taxIdLabels: {
      primary: 'VAT Number',
      secondary: 'Company Registration / UTR',
    },
    allowedIdentityDocTypes: ['passport', 'driving_license', 'residence_permit', 'national_id'],
    defaultIdentityDocType: 'passport',
    localAuthority: {
      label: 'Local Council / Authority',
      authorityName: '',
      statutoryNote: 'Right to Rent & Resident Verification Record',
    },
  },
  INTL: {
    preset: 'INTL',
    countryCode: 'ZZ',
    locale: 'en-GB',
    currency: 'EUR',
    callingCode: '+44',
    phoneValidationMode: 'e164',
    postalCodeLabel: 'Postal Code',
    postalCodePattern: '^[A-Za-z0-9\\s-]{3,12}$',
    postalCodePlaceholder: '10115',
    taxIdLabels: {
      primary: 'Tax ID',
      secondary: 'Registration ID',
    },
    allowedIdentityDocTypes: ['passport', 'national_id', 'driving_license', 'residence_permit'],
    defaultIdentityDocType: 'passport',
    localAuthority: {
      label: 'Local Authority',
      authorityName: '',
      statutoryNote: 'Resident Registration & Verification Record',
    },
  },
};

export const DEFAULT_REGIONAL_PROFILE: IRegionalProfile = REGIONAL_PRESETS.IN;

export const DEFAULT_PAYMENT_RAIL: IPaymentRailConfig = {
  type: 'upi',
  upiEnabled: true,
};

export function getDefaultPaymentRailForPreset(preset: RegionalPresetKey): IPaymentRailConfig {
  if (preset === 'IN') {
    return { type: 'upi', upiEnabled: true };
  }
  if (preset === 'INTL') {
    return { type: 'payment_link', upiEnabled: false };
  }
  return {
    type: 'bank_transfer',
    upiEnabled: false,
    bankRoutingLabel: preset === 'US' ? 'Routing Number (ABA)' : 'Sort Code',
  };
}

// ── Strict Validators ────────────────────────────────────

export function isValidBcp47Locale(locale: string): boolean {
  if (!locale || typeof locale !== 'string') return false;
  const trimmed = locale.trim();
  if (!/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(trimmed)) return false;
  try {
    const canonical = Intl.getCanonicalLocales(trimmed);
    if (canonical.length === 0) return false;
    new Intl.NumberFormat(canonical[0]).format(1);
    return true;
  } catch {
    return false;
  }
}

export function isValidIsoCurrency(currency: string): boolean {
  if (!currency || typeof currency !== 'string') return false;
  const upper = currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(upper)) return false;
  try {
    new Intl.NumberFormat('en-US', { style: 'currency', currency: upper }).format(1);
    return true;
  } catch {
    return false;
  }
}

export function isValidRegexPattern(pattern: string): boolean {
  if (!pattern || typeof pattern !== 'string' || pattern.length > 120) return false;
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

// ── Resolution ───────────────────────────────────────────

export function resolveRegionalProfile(
  partial?: Partial<IRegionalProfile> | null,
): IRegionalProfile {
  if (!partial) return DEFAULT_REGIONAL_PROFILE;
  const basePreset =
    partial.preset && partial.preset in REGIONAL_PRESETS
      ? REGIONAL_PRESETS[partial.preset]
      : DEFAULT_REGIONAL_PROFILE;

  const locale =
    partial.locale && isValidBcp47Locale(partial.locale) ? partial.locale : basePreset.locale;
  const currency =
    partial.currency && isValidIsoCurrency(partial.currency)
      ? partial.currency.toUpperCase()
      : basePreset.currency;
  const postalCodePattern =
    partial.postalCodePattern && isValidRegexPattern(partial.postalCodePattern)
      ? partial.postalCodePattern
      : basePreset.postalCodePattern;

  const allowedIdentityDocTypes =
    Array.isArray(partial.allowedIdentityDocTypes) && partial.allowedIdentityDocTypes.length > 0
      ? partial.allowedIdentityDocTypes
      : basePreset.allowedIdentityDocTypes;

  const defaultIdentityDocType =
    partial.defaultIdentityDocType &&
    allowedIdentityDocTypes.includes(partial.defaultIdentityDocType)
      ? partial.defaultIdentityDocType
      : (allowedIdentityDocTypes[0] ?? basePreset.defaultIdentityDocType);

  return {
    preset: partial.preset ?? basePreset.preset,
    countryCode: partial.countryCode || basePreset.countryCode,
    locale,
    currency,
    callingCode: partial.callingCode || basePreset.callingCode,
    phoneValidationMode: partial.phoneValidationMode ?? basePreset.phoneValidationMode,
    postalCodeLabel: partial.postalCodeLabel || basePreset.postalCodeLabel,
    postalCodePattern,
    postalCodePlaceholder: partial.postalCodePlaceholder ?? basePreset.postalCodePlaceholder,
    taxIdLabels: {
      primary: partial.taxIdLabels?.primary || basePreset.taxIdLabels.primary,
      secondary: partial.taxIdLabels?.secondary || basePreset.taxIdLabels.secondary,
    },
    allowedIdentityDocTypes: [...allowedIdentityDocTypes],
    defaultIdentityDocType,
    localAuthority: {
      label: partial.localAuthority?.label || basePreset.localAuthority.label,
      authorityName:
        partial.localAuthority?.authorityName ?? basePreset.localAuthority.authorityName,
      statutoryNote:
        partial.localAuthority?.statutoryNote ?? basePreset.localAuthority.statutoryNote,
    },
  };
}

export function resolvePaymentRail(
  partial?: Partial<IPaymentRailConfig> | null,
  regional?: Partial<IRegionalProfile> | null,
): IPaymentRailConfig {
  const profile = resolveRegionalProfile(regional);
  const fallback = getDefaultPaymentRailForPreset(profile.preset ?? 'IN');
  if (!partial) return fallback;
  const type: PaymentRailType = partial.type ?? fallback.type;
  return {
    type,
    upiEnabled: typeof partial.upiEnabled === 'boolean' ? partial.upiEnabled : type === 'upi',
    bankAccountName: partial.bankAccountName,
    bankName: partial.bankName,
    bankAccountNumber: partial.bankAccountNumber,
    bankRoutingCode: partial.bankRoutingCode,
    bankRoutingLabel: partial.bankRoutingLabel ?? fallback.bankRoutingLabel,
    bankIban: partial.bankIban,
    paymentLinkUrl: partial.paymentLinkUrl,
    paymentInstructions: partial.paymentInstructions,
  };
}

// ── Phone Normalization & Validation ─────────────────────

const E164_REGEX = /^\+[1-9]\d{6,14}$/;
const IN_MOBILE_REGEX = /^\+91[6-9]\d{9}$/;
/** Clearly invalid Indian demo range: +91 followed by ten digits starting 00. */
export const DEMO_PHONE_REGEX = /^\+9100\d{8}$/;

export interface PhoneValidationOptions {
  demoMode?: boolean;
}

/**
 * Normalizes a phone number string using the active regional profile.
 * - Preserves valid E.164 inputs (`+<country><subscriber>`).
 * - For India (`+91`), preserves 10-digit, 0-prefixed, and 91-prefixed normalization.
 * - For other calling codes, prepends the configured calling code to local digit inputs.
 */
export function normalizePhoneNumber(
  input: string | null | undefined,
  profile?: Partial<IRegionalProfile> | null,
): string {
  if (!input) return '';
  const trimmed = input.trim();
  if (!trimmed) return '';

  const resolved = resolveRegionalProfile(profile);
  const ccDigits = resolved.callingCode.replace(/\D/g, '');
  const digits = trimmed.replace(/\D/g, '');

  if (trimmed.startsWith('+')) {
    if (resolved.countryCode === 'IN' && ccDigits === '91' && trimmed.startsWith('+91')) {
      if (digits.length === 12) return `+${digits}`;
      if (digits.length > 12) return `+91${digits.slice(-10)}`;
    }
    return digits.length > 0 ? `+${digits}` : trimmed;
  }

  // India-specific local formats
  if (resolved.countryCode === 'IN' && ccDigits === '91') {
    if (digits.length === 10 && (/^[6-9]/.test(digits) || /^00\d{8}$/.test(digits))) {
      return `+91${digits}`;
    }
    if (
      digits.length === 11 &&
      digits.startsWith('0') &&
      (/^[6-9]/.test(digits.slice(1)) || /^00\d{8}$/.test(digits.slice(1)))
    ) {
      return `+91${digits.slice(1)}`;
    }
    if (
      digits.length === 12 &&
      digits.startsWith('91') &&
      (/^[6-9]/.test(digits.slice(2)) || /^00\d{8}$/.test(digits.slice(2)))
    ) {
      return `+${digits}`;
    }
    if (digits.length === 13 && digits.startsWith('91')) {
      return `+${digits.slice(0, 12)}`;
    }
    return trimmed;
  }

  // Generic international local-number normalization
  if (ccDigits && digits.startsWith(ccDigits) && digits.length >= ccDigits.length + 7) {
    return `+${digits}`;
  }
  const withoutTrunkZero = digits.startsWith('0') && digits.length >= 9 ? digits.slice(1) : digits;
  if (ccDigits && withoutTrunkZero.length >= 7 && withoutTrunkZero.length <= 12) {
    return `+${ccDigits}${withoutTrunkZero}`;
  }

  return trimmed;
}

/**
 * Validates a phone number against the active regional profile.
 * - `country` mode with `IN`: enforces `+91[6-9]\d{9}` (strict Indian mobile).
 * - `country` mode with other countries: enforces E.164 starting with `callingCode` (or valid E.164).
 * - `e164` mode: enforces standard E.164 (`+[1-9]\d{6,14}`).
 */
export function isValidPhoneNumber(
  input: string | null | undefined,
  profile?: Partial<IRegionalProfile> | null,
  options?: PhoneValidationOptions,
): boolean {
  if (!input) return false;
  const resolved = resolveRegionalProfile(profile);
  const normalized = normalizePhoneNumber(input, resolved);
  if (options?.demoMode && DEMO_PHONE_REGEX.test(normalized)) return true;
  if (resolved.phoneValidationMode === 'country' && resolved.countryCode === 'IN') {
    return IN_MOBILE_REGEX.test(normalized);
  }
  return E164_REGEX.test(normalized);
}

export function getPhoneErrorMessage(profile?: Partial<IRegionalProfile> | null): string {
  const resolved = resolveRegionalProfile(profile);
  if (resolved.phoneValidationMode === 'country' && resolved.countryCode === 'IN') {
    return 'Must be a valid Indian mobile number (+91 followed by 10 digits)';
  }
  return `Must be a valid E.164 phone number (e.g. ${resolved.callingCode} followed by subscriber digits)`;
}

export function getPhonePlaceholder(profile?: Partial<IRegionalProfile> | null): string {
  const resolved = resolveRegionalProfile(profile);
  if (resolved.countryCode === 'IN') return '+91 00000 00000';
  if (resolved.countryCode === 'US') return '+1 415 555 0199';
  if (resolved.countryCode === 'GB') return '+44 7700 900123';
  return `${resolved.callingCode} 0000 000008`;
}

// ── Postal Code Validation ───────────────────────────────

export function isValidPostalCode(
  input: string | null | undefined,
  profile?: Partial<IRegionalProfile> | null,
): boolean {
  if (!input) return false;
  const trimmed = input.trim();
  if (!trimmed) return false;
  const resolved = resolveRegionalProfile(profile);
  try {
    return new RegExp(resolved.postalCodePattern).test(trimmed);
  } catch {
    return trimmed.length >= 3 && trimmed.length <= 16;
  }
}

export function getPostalCodeErrorMessage(profile?: Partial<IRegionalProfile> | null): string {
  const resolved = resolveRegionalProfile(profile);
  if (resolved.countryCode === 'IN' && resolved.postalCodePattern === '^\\d{6}$') {
    return 'Must be a 6-digit PIN Code';
  }
  const example = resolved.postalCodePlaceholder ? ` (e.g. ${resolved.postalCodePlaceholder})` : '';
  return `Must be a valid ${resolved.postalCodeLabel}${example}`;
}

// ── Shared Formatters ────────────────────────────────────

export function getCurrencySymbol(profile?: Partial<IRegionalProfile> | null): string {
  const resolved = resolveRegionalProfile(profile);
  try {
    const parts = new Intl.NumberFormat(resolved.locale, {
      style: 'currency',
      currency: resolved.currency,
      currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? resolved.currency;
  } catch {
    return resolved.currency;
  }
}

export interface CurrencyFormatOptions {
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
  /** When true, always show 2 decimals (e.g. PDF invoices). Otherwise omit .00 for whole amounts. */
  alwaysShowDecimals?: boolean;
}

export function formatCurrencyAmount(
  value: unknown,
  profile?: Partial<IRegionalProfile> | null,
  options?: CurrencyFormatOptions,
): string {
  const resolved = resolveRegionalProfile(profile);
  const amount = Number(value);
  if (!Number.isFinite(amount)) {
    return `${getCurrencySymbol(resolved)}--`;
  }
  const rounded = Math.round(amount * 100) / 100;
  const hasFraction = Math.abs(rounded % 1) > 0.001;
  const minFrac =
    options?.minimumFractionDigits ?? (options?.alwaysShowDecimals || hasFraction ? 2 : 0);
  const maxFrac =
    options?.maximumFractionDigits ?? (options?.alwaysShowDecimals || hasFraction ? 2 : 0);

  return new Intl.NumberFormat(resolved.locale, {
    style: 'currency',
    currency: resolved.currency,
    currencyDisplay: 'narrowSymbol',
    minimumFractionDigits: minFrac,
    maximumFractionDigits: maxFrac,
  }).format(rounded);
}

export function formatRegionalDate(
  value: unknown,
  profile?: Partial<IRegionalProfile> | null,
  options?: Intl.DateTimeFormatOptions,
): string {
  if (value == null || value === '') return '--';
  const resolved = resolveRegionalProfile(profile);
  const raw =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value;
  const date = raw instanceof Date ? raw : new Date(String(raw));
  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat(resolved.locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
    ...options,
  }).format(date);
}

export function formatRegionalMonth(
  value: unknown,
  profile?: Partial<IRegionalProfile> | null,
): string {
  const text = String(value ?? '');
  const match = /^(\d{4})-(\d{2})$/.exec(text);
  if (!match) return text || '--';
  const resolved = resolveRegionalProfile(profile);
  const year = Number(match[1]);
  const month = Number(match[2]);
  return new Intl.DateTimeFormat(resolved.locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}
