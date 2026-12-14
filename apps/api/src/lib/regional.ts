import {
  DEFAULT_REGIONAL_PROFILE,
  getPhoneErrorMessage,
  getPostalCodeErrorMessage,
  isValidPhoneNumber,
  isValidPostalCode,
  normalizePhoneNumber,
  resolveRegionalProfile,
  type IRegionalProfile,
} from '@pg/types';
import { AppConfig } from '../models/appConfig.js';
import { ValidationError } from './errors.js';

export async function getActiveRegionalProfile(): Promise<IRegionalProfile> {
  try {
    const config = await AppConfig.findOne().select('regional').lean();
    return resolveRegionalProfile(config?.regional);
  } catch {
    return DEFAULT_REGIONAL_PROFILE;
  }
}

/**
 * Validates and normalizes a phone number against the active regional profile.
 * Throws ValidationError with a clear regional message on failure.
 */
export function validateRegionalPhone(
  input: string,
  profile: IRegionalProfile,
  fieldName = 'phone',
): string {
  const normalized = normalizePhoneNumber(input, profile);
  if (!isValidPhoneNumber(normalized, profile)) {
    throw new ValidationError(`${fieldName}: ${getPhoneErrorMessage(profile)}`);
  }
  return normalized;
}

/**
 * Validates a postal code against the active regional profile.
 * Throws ValidationError with the configured postal code label on failure.
 */
export function validateRegionalPostalCode(
  input: string | undefined,
  profile: IRegionalProfile,
  fieldName = 'postalCode',
): void {
  if (!input || !input.trim()) return;
  if (!isValidPostalCode(input, profile)) {
    throw new ValidationError(`${fieldName}: ${getPostalCodeErrorMessage(profile)}`);
  }
}
