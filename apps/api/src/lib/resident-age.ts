import { todayInTZ } from './dates.js';

export type ResidentClass = 'adult' | 'minor' | 'unknown';

/**
 * Computes age in whole calendar years for `dob` against `today` (YYYY-MM-DD
 * in the configured PG timezone, defaulting to `todayInTZ()`).
 */
export function ageInYears(dob: Date, today: string = todayInTZ()): number {
  const parts = today.split('-').map(Number);
  const year = parts[0] ?? 0;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  let age = year - dob.getUTCFullYear();
  const monthDelta = month - (dob.getUTCMonth() + 1);
  if (monthDelta < 0 || (monthDelta === 0 && day < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
}

/**
 * Classifies a tenant as 'adult', 'minor', or 'unknown' from `verificationProfile.dob`.
 * Missing or invalid dates return 'unknown'.
 */
export function residentClassForTenant(
  tenant: Record<string, unknown>,
  today?: string,
): ResidentClass {
  const profile = tenant.verificationProfile as { dob?: Date | string } | undefined;
  const rawDob = profile?.dob;
  if (!rawDob) return 'unknown';
  const dob = new Date(rawDob);
  if (Number.isNaN(dob.getTime())) return 'unknown';
  return ageInYears(dob, today) >= 18 ? 'adult' : 'minor';
}

/**
 * Returns true only when the tenant has a valid `verificationProfile.dob`
 * placing them under 18 years old in the PG timezone. Missing or invalid DOB
 * returns false.
 */
export function tenantIsMinor(tenant: Record<string, unknown>, today?: string): boolean {
  return residentClassForTenant(tenant, today) === 'minor';
}
