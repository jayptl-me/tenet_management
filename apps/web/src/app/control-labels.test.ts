/**
 * A control announces the name the screen shows.
 *
 * WCAG 2.5.3 (Label in Name, level A) and 3.3.2 (Labels or Instructions): a
 * speech-input user says what they read, and a screen reader has to have
 * something to say, so the accessible name must contain the visible label. The
 * three house controls that draw their own label also build their own
 * accessible name, so the defect has three shapes here:
 *
 *   1. a visible `<label>` with no `htmlFor` left beside a control that names
 *      itself with `aria-label` - the label labels nothing;
 *   2. one control given both `label=` and `aria-label=` whose texts disagree;
 *   3. a visible `<label>` with no `htmlFor` over a bare `<input>` that has no
 *      name of its own - the field is announced as nothing at all.
 *
 * Found by the round-3 motion audit, F4 (`DocumentUpload.tsx:172`): the native
 * `<select>` became `<Select aria-label="ID type">` under an orphan
 * `<label>Document Type</label>`, so the screen said one thing and the screen
 * reader another. Every control in the tree was walked at that point; this file
 * keeps the walk honest.
 *
 * The third shape was sitting in the same card, one cell to the right
 * (`DocumentUpload.tsx:184`): `<label>Masked ID Number</label>` over an input
 * with no `id`, no `aria-label` and nothing else naming it. Worse than F4,
 * because a screen reader reaches the field with no name to offer.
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
/** How far below a stray label its own input may sit. */
const INPUT_LOOKAHEAD = 12;
/** An input that names itself. */
const NAMED_INPUT = /aria-label(?:ledby)?=/;

type Why = 'orphan-label' | 'different-name' | 'unnamed-input';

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

/**
 * One file's text in, the bare inputs left without a name out.
 *
 * A `<label>` with no `htmlFor` labels nothing. If it also does not wrap its
 * field, and the input below it has neither `aria-label`/`aria-labelledby` nor
 * an `id` that some `htmlFor` in the same file points at, that field is an
 * unnamed edit box.
 */
function unnamedInputsIn(text: string, file: string): Offender[] {
  const lines = text.split('\n');
  const bound = new Set(
    [...text.matchAll(/htmlFor=("([^"]*)"|'([^']*)')/g)].map((match) => match[2] ?? match[3]),
  );
  const found: Offender[] = [];

  lines.forEach((line, index) => {
    if (!ORPHAN_LABEL.test(line)) return;

    const labelTag = openingElement(lines, index);
    if (labelTag.includes('htmlFor')) return;

    // `<label><input /></label>` wraps its own field: already named.
    const rest = lines.slice(index).join('\n');
    const close = rest.indexOf('</label>');
    const body = close === -1 ? '' : rest.slice(rest.indexOf('>') + 1, close);
    if (/<input\b/.test(body)) return;

    const inputStart = lines.findIndex((candidate, offset) => {
      if (offset <= index || offset > index + INPUT_LOOKAHEAD) return false;
      return /<input\b/.test(candidate);
    });
    if (inputStart === -1) return;

    const inputTag = openingElement(lines, inputStart);
    if (/type=("hidden"|'hidden')/.test(inputTag)) return;
    if (NAMED_INPUT.test(inputTag)) return;

    const ownId = /(^|\s)id=("([^"]*)"|'([^']*)')/.exec(inputTag);
    const idValue = ownId?.[3] ?? ownId?.[4];
    if (idValue !== undefined && bound.has(idValue)) return;

    found.push({ file, line: index + 1, control: 'input', why: 'unnamed-input' });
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

  it('no field is announced as an unnamed input', () => {
    const offenders = sourceFiles(SRC)
      .flatMap((file) => unnamedInputsIn(readFileSync(file, 'utf8'), relative(SRC, file)))
      .map((hit) => `${hit.file}:${hit.line} ${hit.control} ${hit.why}`);

    expect(offenders).toEqual([]);
  });

  it('the masked ID field is named by the label the screen shows', () => {
    const upload = readFileSync(join(SRC, 'components/ui/DocumentUpload.tsx'), 'utf8');

    expect(upload).toContain('htmlFor={maskedIdFieldId}');
    expect(upload).toContain('id={maskedIdFieldId}');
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

    // Exactly what DocumentUpload held before the masked-ID field was named.
    const bareInput = [
      '<label className="mb-1 block text-xs font-medium">',
      '  Masked ID Number',
      '</label>',
      '<input',
      '  type="text"',
      '  value={maskedId}',
      "  placeholder={selectedIdType === 'aadhaar' ? 'XXXX-XXXX-1234' : 'Masked ID #'}",
      '/>',
    ].join('\n');
    expect(unnamedInputsIn(bareInput, 'bare.tsx').map((hit) => hit.why)).toEqual([
      'unnamed-input',
    ]);

    // The fix: the label points at the input by id.
    const namedByFor = [
      '<label htmlFor={maskedIdFieldId}>Masked ID Number</label>',
      '<input id={maskedIdFieldId} type="text" value={maskedId} />',
    ].join('\n');
    expect(unnamedInputsIn(namedByFor, 'fixed.tsx')).toEqual([]);

    // A shortcut the fix could have taken: name the input directly.
    const namedByAria = [
      '<label className="mb-1 block text-xs font-medium">Masked ID Number</label>',
      '<input type="text" aria-label="Masked ID Number" value={maskedId} />',
    ].join('\n');
    expect(unnamedInputsIn(namedByAria, 'aria.tsx')).toEqual([]);

    // A label that wraps its input labels it without an id.
    const wrapped = [
      '<label className="mb-1 block text-xs font-medium">',
      '  Masked ID Number',
      '  <input type="text" value={maskedId} />',
      '</label>',
    ].join('\n');
    expect(unnamedInputsIn(wrapped, 'wrapped.tsx')).toEqual([]);
  });
});
