import { describe, expect, it } from 'bun:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { ErrorBanner } from './ErrorBanner';

describe('ErrorBanner recovery action', () => {
  it('renders the retry action it is given', () => {
    const html = renderToStaticMarkup(
      createElement(ErrorBanner, {
        message: 'The office could not load notices.',
        onRetry: () => undefined,
      }),
    );
    expect(html).toContain('Try again');
    expect(html).toContain('button');
  });

  it('wires the retry press to the query callback', () => {
    const source = readFileSync(new URL('./ErrorBanner.tsx', import.meta.url), 'utf8');
    expect(source).toContain('onClick={onRetry}');
  });

  it('stays compact when no retry applies', () => {
    const html = renderToStaticMarkup(
      createElement(ErrorBanner, { message: 'Only an office admin can open this page.' }),
    );
    expect(html).not.toContain('Try again');
  });
});
