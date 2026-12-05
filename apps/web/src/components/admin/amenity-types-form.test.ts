/**
 * The amenity form asks for one field, not two, and the toggles are switches.
 *
 * Jay's 5 Dec review of Settings > Amenity Types scored it 4 for taste and 4 for look:
 *
 *   - "Derive Key from Label" - the form asked for a machine key and a human label side by side,
 *     and the office had to work out the key itself;
 *   - "Remove shadow from selected category chip" - the picked category was the only chip in the
 *     product wearing a button shadow, which read as a raised button rather than a choice;
 *   - "Turn the two boolean cards into two switches" - a checkbox inside a bordered card read as
 *     a fourth list item under Category, not as a setting.
 *
 * `keyFromLabel` is imported and called, not re-implemented: it is the function the form's own
 * onChange uses, so a change to the derivation shows up here. The two visual fixes have no DOM in
 * this repo, so they are read from the component source, with negative controls that put the old
 * markup back and run the same predicate.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { keyFromLabel } from './AmenityTypesTab';

const SOURCE = readFileSync(join(__dirname, 'AmenityTypesTab.tsx'), 'utf8');

describe('the key is made from the label', () => {
  it('turns a typed label into the key the route accepts', () => {
    expect(keyFromLabel('Washing Machine')).toBe('washing_machine');
    expect(keyFromLabel('Wi-Fi')).toBe('wi_fi');
    expect(keyFromLabel('  Hot  Water  ')).toBe('hot_water');
  });

  it('gives every result the shape the route requires', () => {
    // apps/api refuses a key that does not match /^[a-z][a-z0-9_]*$/.
    const PATTERN = /^[a-z][a-z0-9_]*$/;
    for (const label of ['Washing Machine', '2 BHK AC', 'Wi-Fi', 'Café Corner', 'AC']) {
      expect(PATTERN.test(keyFromLabel(label))).toBe(true);
    }
  });

  it('says nothing while the label is empty', () => {
    expect(keyFromLabel('')).toBe('');
    expect(keyFromLabel('   ')).toBe('');
  });

  it('goes red on a label that starts with a digit (negative control)', () => {
    // Without the a_ prefix this case would fail the route pattern only at Save time.
    const naive = '2 bhk ac'.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    expect(/^[a-z]/.test(naive)).toBe(false);
    expect(keyFromLabel('2 BHK AC')).toBe('a_2_bhk_ac');
  });
});

describe('the form does not draw the old controls', () => {
  it('does not set a shadow on the selected category chip', () => {
    expect(SOURCE).not.toContain('shadow-[var(--shadow-button)]');
  });

  it('goes red if the chip shadow comes back (negative control)', () => {
    const shipped = SOURCE.replace(
      'border-[length:var(--bw-default)] border-(--border-color)`',
      'border-[length:var(--bw-default)] border-(--border-color) shadow-[var(--shadow-button)]`',
    );
    expect(shipped).not.toBe(SOURCE);
    expect(shipped).toContain('shadow-[var(--shadow-button)]');
  });

  it('draws both boolean settings as switches', () => {
    expect(SOURCE).toContain('<Switch');
    expect(SOURCE).toContain('checked={formData.showAsStatusLabel}');
    expect(SOURCE).toContain('checked={formData.isPerFloor}');
    expect(SOURCE).not.toContain('CheckboxBox');
  });

  it('goes red if a checkbox card comes back (negative control)', () => {
    const shipped = SOURCE.replace('<Switch', '<CheckboxBox');
    expect(shipped).not.toBe(SOURCE);
    expect(shipped).toContain('CheckboxBox');
  });
});
