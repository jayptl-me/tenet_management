'use client';

import { useId, type ReactNode } from 'react';

export interface ChartTableColumn {
  key: string;
  label: string;
}

export interface ChartTableRow {
  label: string;
  values: Record<string, string>;
}

export interface ChartA11yFrameProps {
  /** Descriptive accessible name for the chart region (WCAG 1.1.1, ARIA6). */
  title: string;
  /** Optional concise summary linked via aria-describedby (WCAG 1.1.1, ARIA15). */
  summary?: string;
  /** Series columns exposed in the visually hidden semantic data table (G92). */
  columns: readonly ChartTableColumn[];
  /** Plotted rows exposed in the visually hidden semantic data table (G92). */
  rows: readonly ChartTableRow[];
  /** Header label for the first (period/category) column. Defaults to "Period". */
  rowHeaderLabel?: string;
  /** Polite status announcement for the currently active/focused datum (WCAG 4.1.3, ARIA22). */
  announcement?: string;
  /** Optional chart shape marker preserved for layout and unit test contracts. */
  chartShape?: string;
  className?: string;
  children: ReactNode;
}

/**
 * Shared accessibility shell for data visualizations.
 *
 * Wraps the visual chart plot in a named region, pairs it with an optional
 * screen-reader summary, exposes every plotted value in a visually hidden
 * semantic HTML table, and hosts a polite live status region for keyboard
 * scrubbing readouts.
 */
export function ChartA11yFrame({
  title,
  summary,
  columns,
  rows,
  rowHeaderLabel = 'Period',
  announcement = '',
  chartShape,
  className,
  children,
}: ChartA11yFrameProps) {
  const summaryId = useId();

  return (
    <div
      role="region"
      aria-label={title}
      aria-describedby={summary ? summaryId : undefined}
      data-chart-shape={chartShape}
      className={className}
    >
      {summary ? (
        <p id={summaryId} className="sr-only">
          {summary}
        </p>
      ) : null}

      {children}

      {columns.length > 0 && rows.length > 0 ? (
        <table className="sr-only">
          <caption>{title}</caption>
          <thead>
            <tr>
              <th scope="col">{rowHeaderLabel}</th>
              {columns.map((column) => (
                <th key={column.key} scope="col">
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={`${row.label}-${rowIndex}`}>
                <th scope="row">{row.label}</th>
                {columns.map((column) => (
                  <td key={column.key}>{row.values[column.key] ?? '—'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}

export default ChartA11yFrame;
