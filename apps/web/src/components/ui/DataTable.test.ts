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
});
