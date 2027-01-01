import {
  DEFAULT_REGIONAL_PROFILE,
  getPhoneErrorMessage,
  getPostalCodeErrorMessage,
  isValidPhoneNumber,
  isValidPostalCode,
  normalizePhoneNumber,
  resolvePaymentRail,
  resolveRegionalProfile,
  type IPaymentRailConfig,
  type IRegionalProfile,
} from '@pg/types';
import { AppConfig } from '../models/appConfig.js';
import { env } from './env.js';
import { ValidationError } from './errors.js';

export async function getActiveRegionalProfile(): Promise<IRegionalProfile> {
  try {
    const config = await AppConfig.findOne().select('regional').lean();
    return resolveRegionalProfile(config?.regional);
  } catch {
    return DEFAULT_REGIONAL_PROFILE;
  }
}

export async function getActiveRegionalAndPaymentConfig(): Promise<{
  regional: IRegionalProfile;
  paymentRail: IPaymentRailConfig;
  pgName: string;
  upiId?: string;
  upiPayeeName?: string;
  address?: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  phone?: string;
  email?: string;
}> {
  try {
    const config = await AppConfig.findOne()
      .select('regional paymentRail pgName upiId upiPayeeName address phone email')
      .lean();
    const regional = resolveRegionalProfile(config?.regional);
    const paymentRail = resolvePaymentRail(config?.paymentRail, regional);
    return {
      regional,
      paymentRail,
      pgName: config?.pgName ?? 'PG Management',
      upiId: config?.upiId,
      upiPayeeName: config?.upiPayeeName,
      address: config?.address,
      phone: config?.phone,
      email: config?.email,
    };
  } catch {
    return {
      regional: DEFAULT_REGIONAL_PROFILE,
      paymentRail: resolvePaymentRail(null, DEFAULT_REGIONAL_PROFILE),
      pgName: 'PG Management',
    };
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
  if (!isValidPhoneNumber(normalized, profile, { demoMode: env.DEMO_MODE })) {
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
