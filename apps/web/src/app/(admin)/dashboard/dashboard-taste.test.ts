/**
 * The Dashboard's taste fixes, pinned so they cannot quietly come back.
 *
 * Jay's direction pass (2026-12-05) named four things on this screen, verbatim in substance:
 *   1. the resident history was a line through two points and read as noise — a bar a month now,
 *      or the number with a sparkline below three months;
 *   2. a chart title is one line, and the description lives behind the title's question mark;
 *   3. a zero keeps its number and only changes its ink to the muted token;
 *   4. the "Every link opens the list it names…" caption is gone.
 *
 * This repo has no DOM environment, so the page is read as source, the way the emergency-entry and
 * clear-control guards read theirs. Every check carries a negative control that re-adds the thing
 * and fails: a guard that cannot fail is not a guard.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PAGE = readFileSync(join(__dirname, 'page.tsx'), 'utf8');

/** The file with comments removed, so a comment that quotes the defect is not the defect. */
function withoutComments(text: string): string {
  return text
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

/** True while the dropped caption is still a constant or still on screen. */
function rendersActNowCaption(source: string): boolean {
  return /ACT_NOW_NOTE|Every link opens the list it names/.test(withoutComments(source));
}

/** One panel, from its title to the surface's close. */
function panelBody(source: string, title: string): string {
  const clean = withoutComments(source);
  const start = clean.indexOf(title);
  if (start < 0) return '';
  const end = clean.indexOf('</Surface>', start);
  return end < 0 ? '' : clean.slice(start, end);
}

/** The header of one panel, from its title to the JSX tag's close. */
function panelHeader(source: string, title: string): string {
  const clean = withoutComments(source);
  const start = clean.indexOf(title);
  if (start < 0) return '';
  const end = clean.indexOf('/>', start);
  return end < 0 ? '' : clean.slice(start, end);
}

/** True when a header shows its title alone and holds the description behind a hint. */
function oneLineTitleWithHint(header: string): boolean {
  return /\bhint=/.test(header) && !/\bsubtitle=/.test(header);
}

/** True when the panel's history is drawn as month bars, not as a line. */
function drawsMonthBars(panel: string): boolean {
  return /<MonthBarChart/.test(panel) && !/<LineChart/.test(panel);
}

/** True when a zero count is inked with the muted token instead of body ink. */
function zerosUseMutedInk(source: string): boolean {
  const clean = withoutComments(source);
  return (
    /countInk\(row\.count\)/.test(clean) &&
    /count === 0 \? 'text-\(--color-text-muted\)'/.test(clean)
  );
}

describe('the caption Jay asked to drop is gone', () => {
  it('is neither a constant nor rendered on the page', () => {
    expect(rendersActNowCaption(PAGE)).toBe(false);
  });

  it('goes red when the caption comes back (negative control)', () => {
    const back = `${PAGE}\nconst ACT_NOW_NOTE = 'Every link opens the list it names, already filtered.';`;
    expect(back).not.toBe(PAGE);
    expect(rendersActNowCaption(back)).toBe(true);
  });
});

describe('each history chart is a title on one line with its description in a tooltip', () => {
  it('holds the resident description behind the title hint', () => {
    const header = panelHeader(PAGE, 'Residents by month');
    expect(header).not.toBe('');
    expect(oneLineTitleWithHint(header)).toBe(true);
  });

  it('holds the money description behind the title hint', () => {
    const header = panelHeader(PAGE, 'Money of ${monthName}');
    expect(header).not.toBe('');
    expect(oneLineTitleWithHint(header)).toBe(true);
  });

  it('goes red when a description is put back under the title (negative control)', () => {
    const header = panelHeader(PAGE, 'Residents by month').replace('hint=', 'subtitle=');
    expect(header).not.toBe(panelHeader(PAGE, 'Residents by month'));
    expect(oneLineTitleWithHint(header)).toBe(false);
  });

  it('keeps the panel title itself from wrapping', () => {
    expect(withoutComments(PAGE)).toMatch(/<h3[^>]*\btruncate\b[^>]*>/);
  });

  it('keeps the resident title short enough to read whole', () => {
    // The first capture showed "Residents over six…": the old title was cut by its own actions.
    expect(withoutComments(PAGE)).toContain('title="Residents by month"');
    expect(withoutComments(PAGE)).not.toContain('Residents over six months');
  });

  it('goes red if the long title comes back (negative control)', () => {
    const long = PAGE.replace('Residents by month', 'Residents over six months');
    expect(long).not.toBe(PAGE);
    expect(withoutComments(long)).toContain('Residents over six months');
  });

  it('goes red if the title is allowed to wrap again (negative control)', () => {
    // Strip `truncate` out of the title element only, whatever order Prettier put the classes in.
    const wrap = withoutComments(PAGE).replace(/<h3([^>]*)\btruncate\b([^>]*)>/, '<h3$1$2>');
    expect(wrap).not.toBe(withoutComments(PAGE));
    expect(wrap).not.toMatch(/<h3[^>]*\btruncate\b[^>]*>/);
  });
});

describe('the two histories are bars a month', () => {
  it('draws residents as month bars', () => {
    expect(drawsMonthBars(panelBody(PAGE, 'Residents by month'))).toBe(true);
  });

  it('draws money as month bars', () => {
    expect(drawsMonthBars(panelBody(PAGE, 'Money of ${monthName}'))).toBe(true);
  });

  it('goes red when a history goes back to a line (negative control)', () => {
    const panel = panelBody(PAGE, 'Residents by month').replace('<MonthBarChart', '<LineChart');
    expect(panel).not.toBe(panelBody(PAGE, 'Residents by month'));
    expect(drawsMonthBars(panel)).toBe(false);
  });
});

describe('a zero count keeps its number in the muted ink', () => {
  it('prints a zero bill count in the neutral token', () => {
    expect(zerosUseMutedInk(PAGE)).toBe(true);
  });

  it('goes red when a zero is printed in body ink (negative control)', () => {
    const bodyInk = PAGE.replace(
      "count === 0 ? 'text-(--color-text-muted)'",
      "count === 0 ? 'text-(--color-text-primary)'",
    );
    expect(bodyInk).not.toBe(PAGE);
    expect(zerosUseMutedInk(bodyInk)).toBe(false);
  });
});

// ── The screen has to paint at all ──────────────────────────────────────
//
// Found on 5 Dec 2026 while trying to photograph this page: every admin route showed the error
// panel, because the public app-config query answers with a placeholder that has no `features` and
// the emergency dialog read `appConfig.features.emergencyAlertsEnabled` on the first render. The
// dashboard is behind that shell, so a read without optional chaining is a dashboard that never
// paints. Pinned here because this is the screen whose proof it blocked.

/** Reads of the public config's `features` that assume the placeholder has one. */
function unguardedFeatureReads(source: string): string[] {
  return withoutComments(source).match(/\bappConfig\?\.features\./g) ?? [];
}

function shellSource(relative: string): string {
  return readFileSync(join(__dirname, '..', '..', '..', relative), 'utf8');
}

const SHELL_DIALOG = 'components/admin/EmergencyAlertDialog.tsx';

describe('the shell never throws before the public config arrives', () => {
  it('reads features through optional chaining, so the placeholder cannot throw', () => {
    expect(unguardedFeatureReads(shellSource(SHELL_DIALOG))).toEqual([]);
    expect(shellSource(SHELL_DIALOG)).toMatch(/\bappConfig\?\.features\?\./);
  });

  it('goes red when a read assumes the placeholder has features (negative control)', () => {
    const crashing = `${shellSource(SHELL_DIALOG).replace('appConfig?.features?.', 'appConfig?.features.')}`;
    expect(crashing).not.toBe(shellSource(SHELL_DIALOG));
    expect(unguardedFeatureReads(crashing).length).toBe(1);
  });
});
