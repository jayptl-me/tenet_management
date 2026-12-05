import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_CONFIG } from '@/hooks/useAppConfig';
import { EmergencyAlertDialog } from './EmergencyAlertDialog';

/**
 * The admin shell mounts this dialog on every page, and its config comes from a query whose
 * placeholder is `DEFAULT_CONFIG` - a placeholder with no `features` block. The component used to
 * read `appConfig?.features.emergencyAlertsEnabled`, which guards the config object but not the
 * `features` key inside it: while the placeholder is in force that read throws, the shell's error
 * boundary catches it, and the whole admin page becomes "This page could not finish loading"
 * before a single control mounts.
 *
 * Both directions are pinned, because a fix that treated "no config yet" as "alerts off" would
 * hide a real switch: an absent config keeps the control (the default the component already
 * chose), and an explicit `false` still removes it.
 */

/** Render the dialog the way the admin shell mounts it: inside a query client. */
function renderWith(client: QueryClient, open: boolean): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(EmergencyAlertDialog, { open, onOpenChange: () => {} }),
    ),
  );
}

describe('the emergency alert reads the placeholder config', () => {
  it('draws instead of throwing while the query still holds DEFAULT_CONFIG', () => {
    // The placeholder really is what the first render sees: no fetch has settled yet.
    expect(DEFAULT_CONFIG.features).toBeUndefined();

    const html = renderWith(new QueryClient(), true);

    expect(html).toContain('role="dialog"');
    expect(html).toContain('Emergency Alert');
    expect(html).toContain('Send Emergency Alert');
  });

  it('still disappears when the config switches it off', () => {
    const client = new QueryClient();
    client.setQueryData(['appConfig', 'public'], {
      ...DEFAULT_CONFIG,
      features: { emergencyAlertsEnabled: false },
    });

    expect(renderWith(client, true)).toBe('');
  });
});
