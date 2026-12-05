/**
 * The clear control must be a real button, not a `role="button"` span inside the trigger.
 *
 * All three pickers drew the little X as `<span role="button" tabIndex={0}>` *inside* the trigger
 * `<button>`. That is nested interactive content: the space key never reached it (only Enter was
 * wired by hand, and only in two of the three), and a screen reader's control list showed one
 * control where there are two. The fix moves it out as a sibling `<button type="button">`, which
 * takes Space and Enter natively.
 *
 * This repo has no DOM environment (`bun test`, no happy-dom or jsdom), so the behaviour cannot be
 * pressed here. What is pinned is the shape that decides it, with a negative control beside every
 * check: a guard that cannot fail is not a guard.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const pickers = ['DatePicker', 'DateTimePicker', 'SearchableSelect'] as const;

function source(name: (typeof pickers)[number]): string {
  return readFileSync(join(__dirname, `${name}.tsx`), 'utf8');
}

/** The file with JSX and line comments removed, so a comment that quotes the defect is not the defect. */
function withoutComments(text: string): string {
  return text.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\/[^\n]*/g, '');
}

/** Every `role="button"` in real markup, not in prose. */
function fakeButtons(text: string): number {
  return (withoutComments(text).match(/role="button"/g) ?? []).length;
}

/** The clear control's own button: `type="button"` and an aria-label that starts with "Clear". */
function clearButton(text: string): string | null {
  const clean = withoutComments(text);
  const match = /<button[\s\S]{0,400}?aria-label="(Clear[^"]*)"/.exec(clean);
  return match ? match[1] : null;
}

/** A button that is a sibling of the trigger, drawn over the field: it must be positioned by CSS. */
function clearButtonIsPositioned(text: string): boolean {
  const clean = withoutComments(text);
  const idx = clean.indexOf('aria-label="Clear');
  if (idx < 0) return false;
  const window = clean.slice(Math.max(0, idx - 400), idx);
  return /\babsolute\b/.test(window);
}

describe.each(pickers)('%s draws its clear control as a real button', (name) => {
  it('has no role="button" fake control left in the markup', () => {
    expect(fakeButtons(source(name))).toBe(0);
  });

  it('has a clear button with a spoken label', () => {
    expect(clearButton(source(name))).not.toBeNull();
  });

  it('puts that button outside the trigger, positioned over the field', () => {
    expect(clearButtonIsPositioned(source(name))).toBe(true);
  });

  it('goes red on the old fake control (negative control)', () => {
    const broken = source(name).replace(
      '<X className',
      '<span role="button" tabIndex={0}><X className',
    );
    expect(fakeButtons(broken)).toBeGreaterThan(0);
  });
});

describe('the date picker no longer sets value and defaultValue on one input', () => {
  it('passes only the controlled value', () => {
    const clean = withoutComments(source('DatePicker'));
    expect(clean).not.toMatch(/value=\{current\}\s*\n\s*defaultValue=/);
    expect(clean).not.toContain('defaultValue={defaultValue}');
  });

  it('goes red if defaultValue comes back beside the value (negative control)', () => {
    const lazy = source('DatePicker').replace(
      'value={current}\n',
      'value={current}\n          defaultValue={defaultValue}\n',
    );
    expect(lazy).not.toBe(source('DatePicker'));
    expect(lazy).toContain('defaultValue={defaultValue}');
  });
});

/**
 * `mock.module` is process-wide in bun, so a stub that returns only the export it needs
 * takes the others away from every test file loaded after it. `DateRangePicker.test.ts`
 * stubs `DatePicker`, and `date-picker.test.ts` imports `calendarView` from the same module,
 * so the gate's single `bun test src/` run failed on file order alone.
 */
describe('a stubbed module keeps the exports it does not replace', () => {
  const stub = withoutComments(readFileSync(join(__dirname, 'DateRangePicker.test.ts'), 'utf8'));

  it('spreads the real picker into its stub instead of replacing it wholesale', () => {
    expect(stub).toMatch(
      /mock\.module\(\s*'\.\/DatePicker'\s*,\s*\(\)\s*=>\s*\(\{\s*\.\.\.realDatePicker/,
    );
  });

  it('goes red on the bare partial stub that broke the run (negative control)', () => {
    const bare = stub.replace('...realDatePicker,', '');
    expect(bare).not.toMatch(/\.\.\.realDatePicker/);
    expect(bare).toMatch(/mock\.module\(\s*'\.\/DatePicker'/);
  });
});

/**
 * Finding 10 was "bare `transition-*` falls back to Tailwind's 150 ms". It named three lines in
 * `SearchableSelect` and one in `TimePicker`; the calendar's own arrows and month cells had the
 * same defect and were not named, so the sweep would have stopped short of the control a person
 * hovers most. Every transition utility in the three pickers now states a ladder duration; this
 * pins that, because "all of them, I checked" is not something a later change can be held to.
 *
 * Same-line only: a `clsx` list split across lines would trip this even when the token is on the
 * next line, which is a deliberate trade for a guard that reads like the thing it protects.
 */
describe('every hover in the three pickers runs on the motion ladder', () => {
  it.each(pickers)('%s names a duration beside every transition utility', (name) => {
    const lines = withoutComments(source(name)).split('\n');
    const bare = lines
      .map((line, index) => ({ line, index: index + 1 }))
      .filter(({ line }) => /transition-(all|colors|transform|opacity|\[)/.test(line))
      .filter(({ line }) => !/duration-\(--|duration-\[var/.test(line))
      .map(({ index }) => `${name}.tsx:${index}`);
    expect(bare).toEqual([]);
  });

  it('goes red on a bare transition (negative control)', () => {
    const broken = withoutComments(source('DatePicker')).replace(
      'transition-colors duration-(--duration-hover)',
      'transition-colors',
    );
    const hits = broken
      .split('\n')
      .filter((line) => /transition-(all|colors|transform|opacity|\[)/.test(line))
      .filter((line) => !/duration-\(--|duration-\[var/.test(line));
    expect(hits.length).toBeGreaterThan(0);
  });
});
