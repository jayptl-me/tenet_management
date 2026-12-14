/**
 * Guardian sharing levels (U3, F1-20/G8) — the one place the resident's
 * per-category choice is resolved for guardian ward reads.
 *
 * Semantics, identical on every surface: a minor ward is always `full`
 * (the pre-existing leave rule, now extended to dues/attendance); otherwise
 * the stored tenant privacy value wins, and a missing value reads as the
 * strictest level (`hidden`). Records what the resident picked; enforcement
 * overrides only while the ward is a minor.
 */
import { todayInTZ } from './dates.js';

export type GuardianLeaveLevel = 'hidden' | 'dates_status' | 'full';
export type GuardianDuesLevel = 'hidden' | 'summary' | 'full';
export type GuardianAttendanceLevel = 'hidden' | 'dates_status' | 'full';

type PrivacyShape = {
  guardianLeaveSharing?: string;
  guardianDuesSharing?: string;
  guardianAttendanceSharing?: string;
};

function privacyOf(tenant: Record<string, unknown>): PrivacyShape {
  return (tenant.privacy as PrivacyShape | undefined) ?? {};
}

/** Consolidates the former guardians.ts/leaves.ts minor checks (identical logic). */
export function isMinorWard(tenant: Record<string, unknown>): boolean {
  const profile = tenant.verificationProfile as { dob?: Date | string } | undefined;
  if (!profile?.dob) return false;
  const dob = new Date(profile.dob);
  if (Number.isNaN(dob.getTime())) return false;
  const [year, month, day] = todayInTZ().split('-').map(Number);
  let age = (year ?? 0) - dob.getUTCFullYear();
  const monthDelta = (month ?? 1) - (dob.getUTCMonth() + 1);
  if (monthDelta < 0 || (monthDelta === 0 && (day ?? 1) < dob.getUTCDate())) age -= 1;
  return age < 18;
}

export function guardianLeaveLevel(tenant: Record<string, unknown>): GuardianLeaveLevel {
  if (isMinorWard(tenant)) return 'full';
  return (privacyOf(tenant).guardianLeaveSharing as GuardianLeaveLevel | undefined) ?? 'hidden';
}

export function guardianDuesLevel(tenant: Record<string, unknown>): GuardianDuesLevel {
  if (isMinorWard(tenant)) return 'full';
  return (privacyOf(tenant).guardianDuesSharing as GuardianDuesLevel | undefined) ?? 'hidden';
}

export function guardianAttendanceLevel(tenant: Record<string, unknown>): GuardianAttendanceLevel {
  if (isMinorWard(tenant)) return 'full';
  return (
    (privacyOf(tenant).guardianAttendanceSharing as GuardianAttendanceLevel | undefined) ?? 'hidden'
  );
}

/** The refusal every consent-hidden detail read answers with (design row gates). */
export function guardianSharingHiddenBody(message: string) {
  return {
    success: false,
    error: { code: 'GUARDIAN_SHARING_HIDDEN', message },
  };
}
