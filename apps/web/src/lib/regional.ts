'use client';

import { useSyncExternalStore } from 'react';
import {
  DEFAULT_PAYMENT_RAIL,
  DEFAULT_REGIONAL_PROFILE,
  resolvePaymentRail,
  resolveRegionalProfile,
  type IPaymentRailConfig,
  type IRegionalProfile,
} from '@pg/types';

let activeRegionalProfile: IRegionalProfile = DEFAULT_REGIONAL_PROFILE;
let activePaymentRail: IPaymentRailConfig = DEFAULT_PAYMENT_RAIL;
let activeDemoMode = false;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeRegional(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveRegionalProfile(): IRegionalProfile {
  return activeRegionalProfile;
}

export function getActivePaymentRail(): IPaymentRailConfig {
  return activePaymentRail;
}

export function getActiveDemoMode(): boolean {
  return activeDemoMode;
}

export function setActiveRegionalProfile(profile?: Partial<IRegionalProfile> | null): void {
  const next = resolveRegionalProfile(profile);
  if (JSON.stringify(next) === JSON.stringify(activeRegionalProfile)) return;
  activeRegionalProfile = next;
  notifyListeners();
}

export function setActivePaymentRail(
  rail?: Partial<IPaymentRailConfig> | null,
  profile?: Partial<IRegionalProfile> | null,
): void {
  const next = resolvePaymentRail(rail, profile ?? activeRegionalProfile);
  if (JSON.stringify(next) === JSON.stringify(activePaymentRail)) return;
  activePaymentRail = next;
  notifyListeners();
}

export function hydrateRegionalFromAppConfig(
  data?: {
    regional?: Partial<IRegionalProfile> | null;
    paymentRail?: Partial<IPaymentRailConfig> | null;
    demoMode?: boolean;
  } | null,
): void {
  if (!data) return;
  const nextProfile = resolveRegionalProfile(data.regional);
  const nextRail = resolvePaymentRail(data.paymentRail, nextProfile);
  const nextDemoMode = Boolean(data.demoMode);
  const profileChanged = JSON.stringify(nextProfile) !== JSON.stringify(activeRegionalProfile);
  const railChanged = JSON.stringify(nextRail) !== JSON.stringify(activePaymentRail);
  const demoChanged = nextDemoMode !== activeDemoMode;
  if (!profileChanged && !railChanged && !demoChanged) return;
  activeRegionalProfile = nextProfile;
  activePaymentRail = nextRail;
  activeDemoMode = nextDemoMode;
  notifyListeners();
}

export function resetRegionalStoreForTests(): void {
  activeRegionalProfile = DEFAULT_REGIONAL_PROFILE;
  activePaymentRail = DEFAULT_PAYMENT_RAIL;
  activeDemoMode = false;
  notifyListeners();
}

function getServerRegionalSnapshot(): IRegionalProfile {
  return DEFAULT_REGIONAL_PROFILE;
}

function getServerPaymentRailSnapshot(): IPaymentRailConfig {
  return DEFAULT_PAYMENT_RAIL;
}

export function useRegionalProfile(): IRegionalProfile {
  return useSyncExternalStore(
    subscribeRegional,
    getActiveRegionalProfile,
    getServerRegionalSnapshot,
  );
}

export function usePaymentRail(): IPaymentRailConfig {
  return useSyncExternalStore(
    subscribeRegional,
    getActivePaymentRail,
    getServerPaymentRailSnapshot,
  );
}
