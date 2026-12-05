/**
 * A cold load of any admin page must not white-screen on the bell's emergency dialog.
 *
 * `NotificationBell` mounts `EmergencyAlertDialog` unconditionally in the admin top bar
 * (`NotificationBell.tsx:246`), and the dialog read
 * `appConfig?.features.emergencyAlertsEnabled` above its own `if (!enabled) return null`.
 * The app-config query seeds `placeholderData: DEFAULT_CONFIG` (`useAppConfig.ts:53`) and
 * `DEFAULT_CONFIG` carries no `features` key, so the guard on `appConfig` alone let the
 * first render dereference `undefined` and throw a TypeError - on every cold load and every
 * refresh of every admin page, closed dialog or not, because `enabled` is computed first.
 *
 * This renders the dialog through the real hook in placeholder mode: a fresh `QueryClient`
 * with no data for `['appConfig', 'public']`, which is exactly the state a first paint sees.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EmergencyAlertDialog } from './EmergencyAlertDialog';

/** Renders the dialog with the app-config query still serving `DEFAULT_CONFIG`. */
function renderColdLoad(open: boolean): string {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(EmergencyAlertDialog, { open, onOpenChange: () => {} }),
    ),
  );
}

const SOURCE = readFileSync(join(__dirname, 'EmergencyAlertDialog.tsx'), 'utf8');

/** True when the feature flag is read through both optional chains. */
function guardsBothHalves(source: string): boolean {
  return /appConfig\?\.features\?\.emergencyAlertsEnabled/.test(source);
}

describe('the emergency dialog survives a cold load', () => {
  it('renders when the app-config query has no data yet (the crash)', () => {
    const html = renderColdLoad(true);
    expect(html).toContain('id="emergency-alert-title"');
    expect(html).toContain('Emergency Alert');
    expect(html).toContain('Send Emergency Alert');
  });

  it('renders even while closed, because the flag is read before the early return', () => {
    expect(() => renderColdLoad(false)).not.toThrow();
  });

  it('reads the flag through features and the flag itself', () => {
    expect(guardsBothHalves(SOURCE)).toBe(true);
  });

  it('goes red when the second optional chain is dropped (negative control)', () => {
    const unguarded = SOURCE.replace(
      'appConfig?.features?.emergencyAlertsEnabled',
      'appConfig?.features.emergencyAlertsEnabled',
    );
    expect(unguarded).not.toBe(SOURCE);
    expect(guardsBothHalves(unguarded)).toBe(false);
  });
});
