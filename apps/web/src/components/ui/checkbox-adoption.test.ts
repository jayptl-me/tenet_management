/**
 * One checkbox, used everywhere.
 *
 * The census (U-5) counted a shared `Checkbox` component and six hand-written
 * copies of the same native input: the table's select-all and row checkboxes,
 * the notifications send-push toggle, the two amenity-definition toggles and the
 * Aadhaar consent box. Six copies is how a control drifts into four shapes.
 *
 * This guard keeps the roster honest in two directions:
 *   1. every listed site renders `CheckboxBox` (or, since the amenity toggles became switches,
 *      the shared `Switch`) and no longer writes its own `<input type="checkbox">`;
 *   2. a repo-wide sweep allows the raw input in exactly two places - the
 *      checkbox itself, and `Switch`, whose knob needs the same peer wiring - so
 *      a seventh copy cannot appear without this file changing.
 *
 * Negative control, run by hand when the guard was added: restoring the raw
 * input in `DocumentUpload.tsx` turns the first assertion red for that file, and
 * a new file with a raw checkbox turns the sweep red.
 */
import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '../..');

/** Every press target that used to draw its own checkbox. */
const SITES = [
  'components/ui/DataTable.tsx',
  'app/(admin)/notifications/page.tsx',
  'components/ui/DocumentUpload.tsx',
] as const;

/**
 * The amenity toggles became switches on 5 Dec 2026 (Jay's review, "turn the two boolean cards
 * into two switches"), so this file now owes the shared `Switch` instead of the shared checkbox.
 * It stays on the roster, one list over, so the second direction of the guard still covers it.
 */
const SWITCH_SITES = ['components/admin/AmenityTypesTab.tsx'] as const;

/** Files allowed to contain `<input type="checkbox">`: the component itself, and the switch. */
const OWNERS = ['components/ui/Checkbox.tsx', 'components/ui/Switch.tsx'] as const;

const RAW_INPUT = /<input\b[\s\S]{0,300}?type="checkbox"/;
/** Either the sibling import (`./Checkbox`) or the alias one. */
const CHECKBOX_IMPORT = /from '(\.\/|@\/components\/ui\/)Checkbox'/;
/** The switch, by the same two import shapes. */
const SWITCH_IMPORT = /from '(\.\/|@\/components\/ui\/)Switch'/;

function source(relative: string): string {
  return readFileSync(join(SRC, relative), 'utf8');
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next') continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith('.tsx') && !entry.name.includes('.test.')) out.push(full);
  }
  return out;
}

describe('every checkbox in the product is the shared one', () => {
  for (const site of SITES) {
    it(`${site} renders CheckboxBox instead of a native input`, () => {
      const text = source(site);
      expect(CHECKBOX_IMPORT.test(text)).toBe(true);
      expect(text).toContain('<CheckboxBox');
      expect(RAW_INPUT.test(text)).toBe(false);
    });
  }

  for (const site of SWITCH_SITES) {
    it(`${site} renders the shared Switch instead of a native input`, () => {
      const text = source(site);
      expect(SWITCH_IMPORT.test(text)).toBe(true);
      expect(text).toContain('<Switch');
      expect(RAW_INPUT.test(text)).toBe(false);
    });
  }

  it('allows the raw input only in the two components that own one', () => {
    const offenders = walk(SRC)
      .map((file) => file.slice(SRC.length + 1))
      .filter((file) => RAW_INPUT.test(readFileSync(join(SRC, file), 'utf8')))
      .filter((file) => !(OWNERS as readonly string[]).includes(file));
    expect(offenders).toEqual([]);
  });

  it('keeps the shared input inside the shared component', () => {
    // If the real input ever leaves Checkbox.tsx, forms stop getting one.
    expect(source('components/ui/Checkbox.tsx')).toContain('type="checkbox"');
  });
});
