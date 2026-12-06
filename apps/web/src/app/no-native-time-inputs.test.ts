/**
 * No native time control comes back.
 *
 * Measured count at a6ef894b, before this unit: **9** - six `type="time"` (attendance new x2,
 * attendance edit x2, laundry new, laundry edit) and three `type="datetime-local"` (visitors edit,
 * payments new, RecordPaymentModal). After the nine call sites moved to `TimePicker` /
 * `DateTimePicker`: **0**.
 *
 * The number is written down because "zero" nobody ever measured is a claim, not a guard. The
 * native control stores `HH:mm` but displays per the OS locale (MDN: datetime-local), cannot take a
 * paste, and auto-advances without a way back, which is why the app replaced it.
 *
 * Three jobs here:
 *   1. walk `apps/web/src` and require zero native time inputs;
 *   2. pin the seven call sites to the new components, so a page cannot quietly fall back;
 *   3. pin the motion of the two panels to the existing ladder (240ms in, 120ms out, 4px rise).
 *
 * Negative control, run by hand on 4 Dec 2026: one `type="time"` put back in
 * `app/(admin)/laundry/new/page.tsx` turned this red and named that file; removed, green again.
 */
import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname, '..');
const SOURCE_FILE = /\.(ts|tsx)$/;
const TEST_FILE = /\.test\.tsx?$/;

// Built from parts so this file's own text cannot satisfy or trip its own scan.
const NATIVE = new RegExp(`type=["'](?:${['time', 'datetime-local'].join('|')})["']`);

/**
 * One file's text in, the native time controls it renders out. The walk and the negative control
 * both go through here, so the control proves the scanner, not a copy of its regex.
 */
function offendersIn(text: string, file: string): string[] {
  const hits: string[] = [];
  text.split('\n').forEach((line, index) => {
    if (NATIVE.test(line)) hits.push(`${file}:${index + 1}`);
  });
  return hits;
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

describe('no native time input in the app', () => {
  it('files every time and date-time entry through the house components', () => {
    const offenders = sourceFiles(SRC).flatMap((file) =>
      offendersIn(readFileSync(file, 'utf8'), relative(SRC, file)),
    );

    expect(offenders).toEqual([]);
  });

  it('the scanner catches a native control when one is put back (negative control)', () => {
    const putBack = ['<input ', 'type=', '"time"', ' />'].join('');
    expect(offendersIn(putBack, 'put-back.tsx')).toEqual(['put-back.tsx:1']);

    const putBackDateTime = ['<input ', 'type=', '"datetime-local"', ' />'].join('');
    expect(offendersIn(putBackDateTime, 'put-back.tsx')).toEqual(['put-back.tsx:1']);

    // The two exemptions the suite leans on: the hidden form value, and a plain date field.
    expect(offendersIn('<input type="hidden" />', 'ok.tsx')).toEqual([]);
    expect(offendersIn(['<input ', 'type=', '"date"', ' />'].join(''), 'ok.tsx')).toEqual([]);
  });
});

describe('the nine replaced controls sit on the two new components', () => {
  const SITES: Array<{ file: string; component: 'TimePicker' | 'DateTimePicker' }> = [
    { file: 'app/(admin)/attendance/new/page.tsx', component: 'TimePicker' },
    { file: 'app/(admin)/attendance/[id]/edit/page.tsx', component: 'TimePicker' },
    { file: 'app/(admin)/laundry/new/page.tsx', component: 'TimePicker' },
    { file: 'app/(admin)/laundry/[id]/edit/page.tsx', component: 'TimePicker' },
    { file: 'app/(admin)/visitors/[id]/edit/page.tsx', component: 'DateTimePicker' },
    { file: 'app/(admin)/payments/new/page.tsx', component: 'DateTimePicker' },
    { file: 'components/admin/RecordPaymentModal.tsx', component: 'DateTimePicker' },
  ];

  for (const site of SITES) {
    it(`${site.file} renders its own ${site.component}`, () => {
      const source = readFileSync(join(SRC, site.file), 'utf8');
      expect(source).toContain(`from '@/components/ui/${site.component}'`);
      expect(source).toMatch(new RegExp(`<${site.component}\\b`));
    });
  }
});

describe('the time field is ours: hidden value, typable segments, its own motion', () => {
  const FIELD = readFileSync(join(SRC, 'components/ui/TimeField.tsx'), 'utf8');
  const TIME_PANEL = readFileSync(join(SRC, 'components/ui/TimePicker.tsx'), 'utf8');
  const DATE_PANEL = readFileSync(join(SRC, 'components/ui/DateTimePicker.tsx'), 'utf8');
  const CSS = readFileSync(join(SRC, 'app/globals.css'), 'utf8');

  it('keeps the form value in a hidden input, the seam DatePicker already uses', () => {
    expect(DATE_PANEL).toContain('type="hidden"');
  });

  it('draws a colon that never takes focus and reads a paste', () => {
    expect(FIELD).toContain('aria-hidden="true"');
    expect(FIELD).toContain('onPaste={handlePaste}');
  });

  it('opens both panels on the picker motion, not a stock animation', () => {
    expect(TIME_PANEL).toContain('motion-picker');
    expect(DATE_PANEL).toContain('motion-picker');
  });

  it('uses the ladder tokens: 240ms in, 120ms out, a 4px rise', () => {
    expect(CSS).toMatch(
      /\.motion-picker\[data-state='open'\]\s*\{\s*animation:\s*motion-picker-in var\(--duration-large\) var\(--ease-out-soft\);/,
    );
    expect(CSS).toMatch(
      /\.motion-picker\[data-state='closed'\]\s*\{\s*animation:\s*motion-picker-out var\(--duration-exit\) var\(--ease-in-soft\);/,
    );

    // Read the keyframe's own body: the whole file also holds a 10px dialog rise further down,
    // and an unscoped `[\s\S]*?` reaches it and reports this panel for another rung's number.
    const body = (name: string) =>
      new RegExp(`@keyframes ${name} \\{([\\s\\S]*?)\\n\\}`).exec(CSS)?.[1] ?? '';
    const riseIn = body('motion-picker-in');
    const riseOut = body('motion-picker-out');

    expect(riseIn).toContain('translateY(4px)');
    // The reference numbers this unit was told to avoid: a 10px rise and a modal's 500ms.
    expect(riseIn).not.toMatch(/translateY\(1[0-9]px\)/);
    expect(riseOut).toContain('translateY(2px)');
    expect(CSS).not.toMatch(/motion-picker-in\s+5\d\dms/);
  });
});
