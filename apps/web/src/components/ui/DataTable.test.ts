import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DataTable } from './DataTable';

type Row = { id: string; name: string };

const columns = [{ header: 'Name', accessor: 'name' as keyof Row }];

describe('DataTable failed-read suppression', () => {
  it('renders no framed table when the caller suppresses the empty state after a failed read', () => {
    const html = renderToStaticMarkup(
      createElement(DataTable<Row>, {
        columns,
        data: [],
        keyExtractor: (row: Row) => row.id,
        emptyState: null,
      }),
    );
    expect(html).toBe('');
  });

  it('keeps the ordinary empty table copy when no failure was reported', () => {
    const html = renderToStaticMarkup(
      createElement(DataTable<Row>, {
        columns,
        data: [],
        keyExtractor: (row: Row) => row.id,
      }),
    );
    expect(html).toContain('No data found');
  });

  it('renders no empty-state answer or create action for a failed read', () => {
    const props = {
      columns,
      data: [],
      keyExtractor: (row: Row) => row.id,
      readFailed: true,
      onRetry: () => {},
      emptyState: createElement(
        'div',
        null,
        createElement('h2', null, 'No residents yet'),
        createElement('button', null, 'Add Tenant'),
      ),
    };
    const html = renderToStaticMarkup(createElement(DataTable<Row>, props));
    expect(html).not.toContain('No residents yet');
    expect(html).not.toContain('Add Tenant');
    expect(html).toContain('Try again');
  });
});

/**
 * The select-all header is the one place a checkbox has three states, and the
 * half-selected lease has to survive the swap from the native input to our own
 * box: `indeterminate` is a DOM property, so it is drawn from the prop here
 * instead of handed to the browser's accent colour.
 */
describe('DataTable selection uses the shared checkbox', () => {
  const rows: Row[] = [
    { id: 'a', name: 'A' },
    { id: 'b', name: 'B' },
  ];

  function renderSelection(selected: string[]): { header: string; body: string } {
    const html = renderToStaticMarkup(
      createElement(DataTable<Row>, {
        columns,
        data: rows,
        keyExtractor: (row: Row) => row.id,
        selectable: true,
        selectedKeys: new Set(selected),
        onSelectionChange: () => {},
      }),
    );
    const split = html.indexOf('</thead>');
    return { header: html.slice(0, split), body: html.slice(split) };
  }

  it('draws our box for both the header and every row', () => {
    const { header, body } = renderSelection([]);
    expect(header).toContain('control-press');
    expect(header).toContain('peer sr-only');
    expect(body.match(/peer sr-only/g)?.length ?? 0).toBe(rows.length);
    // the native accent repeat is gone
    expect(header).not.toContain('accent-(--color-brand-500)');
  });

  it('shows a dash when only some rows on the page are chosen', () => {
    const { header } = renderSelection(['a']);
    expect(header).toContain('data-mark="dash"');
    expect(header).not.toContain('data-mark="check"');
  });

  it('shows a tick and no dash when the whole page is chosen', () => {
    const { header } = renderSelection(['a', 'b']);
    expect(header).toContain('data-mark="check"');
    expect(header).not.toContain('data-mark="dash"');
  });
});

describe('DataTable header cells declare column scope', () => {
  const rows: Row[] = [{ id: 'a', name: 'A' }];
  const twoColumns = [
    { header: 'Name', accessor: 'name' as keyof Row },
    { header: 'ID', accessor: 'id' as keyof Row },
  ];

  it('adds scope="col" to every column header th', () => {
    const html = renderToStaticMarkup(
      createElement(DataTable<Row>, {
        columns: twoColumns,
        data: rows,
        keyExtractor: (row: Row) => row.id,
      }),
    );
    const thead = html.slice(0, html.indexOf('</thead>'));
    const thMatches = thead.match(/<th\b[^>]*>/g) ?? [];
    expect(thMatches.length).toBe(2);
    for (const tag of thMatches) {
      expect(tag).toContain('scope="col"');
    }
  });

  it('adds scope="col" to the selection header th as well as every column th', () => {
    const html = renderToStaticMarkup(
      createElement(DataTable<Row>, {
        columns: twoColumns,
        data: rows,
        keyExtractor: (row: Row) => row.id,
        selectable: true,
        selectedKeys: new Set<string>(),
        onSelectionChange: () => {},
      }),
    );
    const thead = html.slice(0, html.indexOf('</thead>'));
    const thMatches = thead.match(/<th\b[^>]*>/g) ?? [];
    expect(thMatches.length).toBe(3);
    for (const tag of thMatches) {
      expect(tag).toContain('scope="col"');
    }
  });
});
