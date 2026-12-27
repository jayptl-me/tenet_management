import {
  getPhoneErrorMessage,
  getPhonePlaceholder,
  isValidPhoneNumber,
  normalizePhoneNumber,
  type IRegionalProfile,
  type PhoneValidationOptions,
} from '@pg/types';
import { getActiveDemoMode, getActiveRegionalProfile } from '@/lib/regional';

/**
 * Normalize Indian mobile numbers to +91XXXXXXXXXX for legacy callers and tests.
 * Accepts 10-digit local, 0-prefixed, 91-prefixed, or already +91 forms.
 */
export function normalizeInPhone(input: string | null | undefined): string {
  if (!input) return '';
  const digits = input.replace(/\D/g, '');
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
  if (input.trim().startsWith('+91') && digits.length >= 12) {
    return `+91${digits.slice(-10)}`;
  }
  return input.trim();
}

/** Zod-friendly refine: true when value is valid +91 mobile (after normalize). */
export function isValidInPhone(
  input: string | null | undefined,
  options?: PhoneValidationOptions,
): boolean {
  const normalized = normalizeInPhone(input);
  if (options?.demoMode && /^\+9100\d{8}$/.test(normalized)) return true;
  return /^\+91[6-9]\d{9}$/.test(normalized);
}

/** Normalize a phone number according to the active property's regional profile. */
export function normalizePhone(
  input: string | null | undefined,
  profile?: Partial<IRegionalProfile> | null,
): string {
  return normalizePhoneNumber(input, profile ?? getActiveRegionalProfile());
}

/** Validate a phone number according to the active property's regional profile. */
export function isValidPhone(
  input: string | null | undefined,
  profile?: Partial<IRegionalProfile> | null,
  options?: PhoneValidationOptions,
): boolean {
  return isValidPhoneNumber(input, profile ?? getActiveRegionalProfile(), {
    demoMode: options?.demoMode ?? getActiveDemoMode(),
  });
}

/** Get a localized phone placeholder for the active property's regional profile. */
export function getRegionalPhonePlaceholder(profile?: Partial<IRegionalProfile> | null): string {
  return getPhonePlaceholder(profile ?? getActiveRegionalProfile());
}

/** Get a localized phone validation error message for the active property's regional profile. */
export function getRegionalPhoneError(profile?: Partial<IRegionalProfile> | null): string {
  return getPhoneErrorMessage(profile ?? getActiveRegionalProfile());
}
