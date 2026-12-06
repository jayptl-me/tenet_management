/**
 * The emergency broadcast is not a button in every page header.
 *
 * The picture review of 2026-12-05 found the loudest control in the product — a filled red
 * "Emergency" pill — pinned in the admin top bar, so it appeared above the laundry rota, the invoices
 * and the amenity settings alike, and it sat beside the bell that already owns everything the office
 * sends out. The instruction was to move it into the bell and keep it out of every page header.
 *
 * What this file pins, in three parts, because any one of them alone would let the pill come back:
 *   - the admin layout renders no emergency control of its own;
 *   - the bell offers the broadcast as a row in its own menu, not as a header button;
 *   - the dialog takes `open` and `onOpenChange` from its caller and holds no `useState` of its own,
 *     so a second copy of it cannot quietly grow a trigger.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const LAYOUT = readFileSync(join(__dirname, '..', '..', 'app', '(admin)', 'layout.tsx'), 'utf8');
const BELL = readFileSync(join(__dirname, 'NotificationBell.tsx'), 'utf8');
/** Empty when the dialog does not exist, so the red-before run fails on an assertion, not a crash. */
const DIALOG = (() => {
  try {
    return readFileSync(join(__dirname, 'EmergencyAlertDialog.tsx'), 'utf8');
  } catch {
    return '';
  }
})();

/** True when the admin header still renders an emergency trigger. */
function headerHasEmergencyTrigger(source: string): boolean {
  return (
    /<EmergencyAlert(Button|Dialog)/.test(source) || /EmergencyAlert(Button|Dialog)/.test(source)
  );
}

/** True when the bell carries the emergency entry as one of its own menu rows. */
function bellOwnsTheEntry(source: string): boolean {
  return (
    /Send an emergency alert/.test(source) &&
    /<EmergencyAlertDialog open=\{emergencyOpen\} onOpenChange=\{setEmergencyOpen\}/.test(source)
  );
}

/** True when the dialog is controlled by its caller rather than opening itself. */
function dialogIsControlled(source: string): boolean {
  return (
    /export function EmergencyAlertDialog\(\{[\s\S]*?\bopen\b[\s\S]*?\bonOpenChange\b[\s\S]*?\}/.test(
      source,
    ) && !/const \[(isOpen|open), set(IsOpen|Open)\]/.test(source)
  );
}

describe('the emergency broadcast lives in the bell', () => {
  it('is not in the admin layout at all', () => {
    expect(headerHasEmergencyTrigger(LAYOUT)).toBe(false);
  });

  it('is a row in the bell menu, with the dialog mounted beside it', () => {
    expect(bellOwnsTheEntry(BELL)).toBe(true);
  });

  it('takes its open state from the caller', () => {
    expect(dialogIsControlled(DIALOG)).toBe(true);
  });

  it('goes red on the pill coming back to the header (negative control)', () => {
    const back = LAYOUT.replace(
      '            <DarkModeToggle />',
      '            <DarkModeToggle />\n            <EmergencyAlertButton />',
    );
    expect(back).not.toBe(LAYOUT);
    expect(headerHasEmergencyTrigger(back)).toBe(true);
  });

  it('goes red when the dialog grows its own state (negative control)', () => {
    const selfDriven = DIALOG.replace(
      '  const { data: appConfig } = useAppConfigPublic();',
      '  const [isOpen, setIsOpen] = useState(false);\n  const { data: appConfig } = useAppConfigPublic();',
    );
    expect(selfDriven).not.toBe(DIALOG);
    expect(dialogIsControlled(selfDriven)).toBe(false);
  });

  it('goes red when the bell loses the row (negative control)', () => {
    const stripped = BELL.replace(/Send an emergency alert/, 'Broadcast');
    expect(stripped).not.toBe(BELL);
    expect(bellOwnsTheEntry(stripped)).toBe(false);
  });
});
