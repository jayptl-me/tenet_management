/**
 * A control announces the name the screen shows.
 *
 * WCAG 2.5.3 (Label in Name, level A): a speech-input user says what they read,
 * so the accessible name must contain the visible label. The three house
 * controls that draw their own label also build their own accessible name, so
 * the defect has two shapes here:
 *
 *   1. a visible `<label>` with no `htmlFor` left beside a control that names
 *      itself with `aria-label` - the label labels nothing;
 *   2. one control given both `label=` and `aria-label=` whose texts disagree.
 *
 * Found by the round-3 motion audit, F4 (`DocumentUpload.tsx:172`): the native
 * `<select>` became `<Select aria-label="ID type">` under an orphan
 * `<label>Document Type</label>`, so the screen said one thing and the screen
 * reader another. Every control in the tree was walked at that point; this file
 * keeps the walk honest.
 *
 * A name that is a superset of the visible text is allowed by 2.5.3, so
 * `label="The day to fill"` with `aria-label="The day to fill with this menu"`
 * is not reported. Only a name that leaves the visible words out is.
 *
 * The walk and the negative control both go through `offendersIn`, so the
 * control proves the scanner rather than a copy of its rules.
 */
import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '..');
const SOURCE_FILE = /\.(ts|tsx)$/;
const TEST_FILE = /\.test\.tsx?$/;

/** The house controls that draw their own label and their own accessible name. */
const CONTROL = /<(Select|SearchableSelect|DatePicker)\b/;
/** A `<label` opening tag with no `htmlFor` before its `>`. */
const ORPHAN_LABEL = /<label\b(?![^>]*htmlFor)/;
/** How far above a control a stray label may sit and still be its label. */
const LOOKBACK = 8;

type Why = 'orphan-label' | 'different-name';

interface Offender {
  file: string;
  line: number;
  control: string;
  why: Why;
}

/** True when the JSX opening element ends on this line. */
function closesTag(line: string): boolean {
  const withoutStrings = line.replace(/"[^"]*"|'[^']*'/g, '').trimEnd();
  return withoutStrings.endsWith('/>') || withoutStrings.endsWith('>');
}

/** One control's opening element, its props read across as many lines as it takes. */
function openingElement(lines: string[], start: number): string {
  const parts: string[] = [];
  for (let i = start; i < lines.length && i < start + 20; i += 1) {
    parts.push(lines[i]);
    if (closesTag(lines[i])) break;
  }
  return parts.join('\n');
}

/** One file's text in, the controls whose label and name disagree out. */
function offendersIn(text: string, file: string): Offender[] {
  const lines = text.split('\n');
  const found: Offender[] = [];

  lines.forEach((line, index) => {
    const opener = CONTROL.exec(line);
    if (!opener) return;

    const props = openingElement(lines, index);
    const announced = /aria-label=("([^"]*)"|'([^']*)')/.exec(props);
    // `(^|\s)` keeps `aria-label=` from counting as the `label=` prop.
    const shown = /(^|\s)label=("([^"]*)"|'([^']*)'|\{)/.exec(props);

    if (shown && announced) {
      const visible = shown[3] ?? shown[4];
      const name = announced[2] ?? announced[3];
      if (visible === undefined || name === undefined) return;
      // 2.5.3 asks only that the name keeps the visible words; extra words are fine.
      if (!name.toLowerCase().includes(visible.toLowerCase())) {
        found.push({ file, line: index + 1, control: opener[1], why: 'different-name' });
      }
      return;
    }

    if (!announced) return;

    const above = lines.slice(Math.max(0, index - LOOKBACK), index);
    if (above.some((candidate) => ORPHAN_LABEL.test(candidate))) {
      found.push({ file, line: index + 1, control: opener[1], why: 'orphan-label' });
    }
  });

  return found;
}

function sourceFiles(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      sourceFiles(full, found);
      continue;
    }
    if (!SOURCE_FILE.test(entry.name) || TEST_FILE.test(entry.name)) continue;
    found.push(full);
  }
  return found;
}

describe('a control announces the name the screen shows', () => {
  it('no control is labelled one thing and named another', () => {
    const offenders = sourceFiles(SRC)
      .flatMap((file) => offendersIn(readFileSync(file, 'utf8'), relative(SRC, file)))
      .map((hit) => `${hit.file}:${hit.line} ${hit.control} ${hit.why}`);

    expect(offenders).toEqual([]);
  });

  it('the document-type control is labelled by its visible label', () => {
    const upload = readFileSync(join(SRC, 'components/ui/DocumentUpload.tsx'), 'utf8');

    expect(upload).toContain('label="Document Type"');
    expect(upload).not.toContain('aria-label="ID type"');
  });

  it('catches the shape that shipped and passes the correct ones (negative control)', () => {
    // Exactly what DocumentUpload held before F4 was fixed.
    const shipped = [
      '<label className="mb-1 block text-xs font-medium">',
      '  Document Type',
      '</label>',
      '<Select',
      '  size="compact"',
      '  aria-label="ID type"',
      '  options={ID_OPTIONS}',
      '/>',
    ].join('\n');
    expect(offendersIn(shipped, 'shipped.tsx').map((hit) => hit.why)).toEqual(['orphan-label']);

    // A visible label associated properly, then a filter-bar control naming itself.
    const filterBar = [
      '<label htmlFor="document-type">Document Type</label>',
      '<Select',
      '  aria-label="Filter by status"',
      '  options={options}',
      '/>',
    ].join('\n');
    expect(offendersIn(filterBar, 'filter.tsx')).toEqual([]);

    // Both props, one string: not a defect.
    const oneName = [
      '<Select',
      '  label="Sharing type"',
      '  aria-label="Sharing type"',
      '  options={options}',
      '/>',
    ].join('\n');
    expect(offendersIn(oneName, 'rooms.tsx')).toEqual([]);

    // A name that keeps the visible words and adds to them is allowed by 2.5.3.
    const superset = [
      '<DatePicker',
      '  label="The day to fill"',
      '  aria-label="The day to fill with this menu"',
      '/>',
    ].join('\n');
    expect(offendersIn(superset, 'menus.tsx')).toEqual([]);

    // Two props, two names: the second shape of the defect.
    const twoNames = [
      '<Select',
      '  label="Document Type"',
      '  aria-label="ID type"',
      '  options={options}',
      '/>',
    ].join('\n');
    expect(offendersIn(twoNames, 'two-names.tsx').map((hit) => hit.why)).toEqual([
      'different-name',
    ]);
  });
});
