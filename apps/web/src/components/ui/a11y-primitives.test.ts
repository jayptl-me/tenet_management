import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ActionMenu } from './ActionMenu';
import { DetailCard } from './DetailCard';
import { FormSection } from './FormSection';
import { StatusTabs } from './StatusTabs';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './Tabs';

const WEB_SRC = resolve(import.meta.dir, '../..');

function readSource(relativePath: string): string {
  return readFileSync(resolve(WEB_SRC, relativePath), 'utf8');
}

describe('ActionMenu Radix DropdownMenu wrapper', () => {
  it('renders an accessible menu trigger button with aria-haspopup="menu"', () => {
    const html = renderToStaticMarkup(
      createElement(ActionMenu, {
        items: [
          { label: 'View', onClick: () => {} },
          { label: 'Archive', onClick: () => {}, variant: 'danger' },
        ],
      }),
    );
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('Actions');
  });

  it('stops click propagation on trigger, content, and items so DataTable row navigation does not fire', () => {
    const src = readSource('components/ui/ActionMenu.tsx');
    expect(src).toContain('@radix-ui/react-dropdown-menu');
    expect(src).toContain('DropdownMenu.Trigger');
    expect(src).toContain('DropdownMenu.Content');
    expect(src).toContain('DropdownMenu.Item');
    expect(src.match(/stopPropagation\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });

  it('replaces the custom VisitorActionsMenu state machine in visitors/page.tsx', () => {
    const src = readSource('app/(admin)/visitors/page.tsx');
    expect(src).toContain("import { ActionMenu } from '@/components/ui/ActionMenu'");
    expect(src).toContain('<ActionMenu items={actions} />');
    expect(src).not.toContain('role="menu"');
    expect(src).not.toContain('role="menuitem"');
  });
});

describe('Tabs Radix wrapper', () => {
  it('renders type="button", roving tabIndex, aria-selected, aria-controls, and linked role="tabpanel"', () => {
    const html = renderToStaticMarkup(
      createElement(
        Tabs,
        { value: 'compose', onValueChange: () => {} },
        createElement(
          TabsList,
          { variant: 'segmented', 'aria-label': 'Notification views' },
          createElement(TabsTrigger, { variant: 'segmented', value: 'compose' }, 'Compose'),
          createElement(TabsTrigger, { variant: 'segmented', value: 'history' }, 'History'),
        ),
        createElement(TabsContent, { value: 'compose' }, 'Compose body'),
        createElement(TabsContent, { value: 'history' }, 'History body'),
      ),
    );
    expect(html).toContain('role="tablist"');
    expect(html).toContain('aria-label="Notification views"');
    const triggers = html.match(/<button\b[^>]*role="tab"[^>]*>/g) ?? [];
    expect(triggers.length).toBe(2);
    for (const trigger of triggers) {
      expect(trigger).toContain('type="button"');
      expect(trigger).toContain('aria-controls="');
    }
    expect(triggers[0]).toContain('aria-selected="true"');
    expect(triggers[0]).toContain('data-state="active"');
    expect(triggers[0]).toContain('data-radix-collection-item=""');
    expect(triggers[1]).toContain('aria-selected="false"');
    expect(triggers[1]).toContain('data-state="inactive"');
    expect(triggers[1]).toContain('tabindex="-1"');

    const controlsMatch = triggers[0]?.match(/aria-controls="([^"]+)"/);
    expect(controlsMatch?.[1]).toBeTruthy();
    expect(html).toContain(`role="tabpanel"`);
    expect(html).toContain(`id="${controlsMatch?.[1]}"`);
    expect(html).toContain('Compose body');
  });

  it('is adopted by settings/page.tsx and notifications/page.tsx', () => {
    const settingsSrc = readSource('app/(admin)/settings/page.tsx');
    const notificationsSrc = readSource('app/(admin)/notifications/page.tsx');

    for (const src of [settingsSrc, notificationsSrc]) {
      expect(src).toContain("from '@/components/ui/Tabs'");
      expect(src).toContain('<TabsList');
      expect(src).toContain('<TabsTrigger');
      expect(src).toContain('<TabsContent');
      expect(src).not.toContain('role="tablist"');
      expect(src).not.toContain('role="tab"');
      expect(src).not.toContain('role="tabpanel"');
    }
  });
});

describe('StatusTabs Radix refactor', () => {
  const sampleTabs = [
    { key: '', label: 'All', count: 12 },
    { key: 'arrived', label: 'On site', count: 5, tone: 'success' as const },
    { key: 'expected', label: 'Expected', count: 7, tone: 'brand' as const },
  ];

  it('renders Radix tablist and triggers with roving tabIndex and empty-key support', () => {
    const html = renderToStaticMarkup(
      createElement(StatusTabs, {
        tabs: sampleTabs,
        active: '',
        onChange: () => {},
        panelId: 'visitors-list-panel',
      }),
    );
    expect(html).toContain('role="tablist"');
    const triggers = html.match(/<button\b[^>]*role="tab"[^>]*>/g) ?? [];
    expect(triggers.length).toBe(3);
    expect(triggers[0]).toContain('aria-selected="true"');
    expect(triggers[0]).toContain('data-state="active"');
    expect(triggers[0]).toContain('data-radix-collection-item=""');
    expect(triggers[0]).toContain('aria-controls="visitors-list-panel"');
    expect(triggers[1]).toContain('aria-selected="false"');
    expect(triggers[1]).toContain('data-state="inactive"');
    expect(triggers[1]).toContain('tabindex="-1"');
    expect(triggers[2]).toContain('aria-selected="false"');
    expect(triggers[2]).toContain('data-state="inactive"');
    expect(triggers[2]).toContain('tabindex="-1"');
  });

  it('renders a linked Radix tabpanel when children are provided', () => {
    const html = renderToStaticMarkup(
      createElement(
        StatusTabs,
        {
          tabs: sampleTabs,
          active: 'arrived',
          onChange: () => {},
        },
        createElement('p', null, 'Filtered rows'),
      ),
    );
    const activeTrigger = html.match(/<button\b[^>]*aria-selected="true"[^>]*>/)?.[0] ?? '';
    const controlsId = activeTrigger.match(/aria-controls="([^"]+)"/)?.[1];
    expect(controlsId).toBeTruthy();
    expect(html).toContain('role="tabpanel"');
    expect(html).toContain(`id="${controlsId}"`);
    expect(html).toContain('Filtered rows');
  });

  it('omits dangling aria-controls when neither panelId nor children are supplied', () => {
    const html = renderToStaticMarkup(
      createElement(StatusTabs, {
        tabs: sampleTabs,
        active: 'arrived',
        onChange: () => {},
      }),
    );
    expect(html).not.toContain('aria-controls=');
  });
});

describe('DetailCard and FormSection heading hierarchy', () => {
  it('DetailCard renders h2 by default and h3 when headingLevel={3}', () => {
    const defaultHtml = renderToStaticMarkup(
      createElement(DetailCard, { title: 'Resident details' }, 'Body'),
    );
    expect(defaultHtml).toContain('<h2 ');
    expect(defaultHtml).not.toContain('<h3 ');

    const nestedHtml = renderToStaticMarkup(
      createElement(DetailCard, { title: 'Nested details', headingLevel: 3 }, 'Body'),
    );
    expect(nestedHtml).toContain('<h3 ');
    expect(nestedHtml).not.toContain('<h2 ');
  });

  it('FormSection renders h2 by default and h3 when headingLevel={3}', () => {
    const defaultHtml = renderToStaticMarkup(
      createElement(FormSection, { title: 'Basic information' }, 'Fields'),
    );
    expect(defaultHtml).toContain('<h2 ');
    expect(defaultHtml).not.toContain('<h3 ');

    const nestedHtml = renderToStaticMarkup(
      createElement(FormSection, { title: 'Subsection', headingLevel: 3 }, 'Fields'),
    );
    expect(nestedHtml).toContain('<h3 ');
    expect(nestedHtml).not.toContain('<h2 ');
  });
});

describe('Semantic roles replacing prohibited aria-label on roleless divs', () => {
  it('LeaveAttendanceImpact and leaves/[id]/page.tsx use ul with list-none and li items', () => {
    const impactSrc = readSource('components/ui/LeaveAttendanceImpact.tsx');
    expect(impactSrc).toContain('list-none');
    expect(impactSrc).toContain('aria-label="Leave window days"');
    expect(impactSrc).not.toMatch(/<div[^>]*aria-label="Leave window days"/);

    const leavesDetailSrc = readSource('app/(admin)/leaves/[id]/page.tsx');
    expect(leavesDetailSrc).toContain('list-none');
    expect(leavesDetailSrc).toContain('aria-label="The days of the leave window"');
    expect(leavesDetailSrc).not.toMatch(/<div[^>]*aria-label="The days of the leave window"/);
  });

  it('settings/page.tsx loading skeleton carries role="status" and aria-busy="true"', () => {
    const settingsSrc = readSource('app/(admin)/settings/page.tsx');
    expect(settingsSrc).toMatch(
      /role="status"[^>]*aria-busy="true"[^>]*aria-label="Loading settings"/,
    );
  });

  it('complaints new and edit pages carry role="group" on Priority scale containers', () => {
    const editSrc = readSource('app/(admin)/complaints/[id]/edit/page.tsx');
    const newSrc = readSource('app/(admin)/complaints/new/page.tsx');
    expect(editSrc).toMatch(/role="group"[\s\S]{0,120}aria-label="Priority scale"/);
    expect(newSrc).toMatch(/role="group"[\s\S]{0,120}aria-label="Priority scale"/);
  });
});
