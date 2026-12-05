/**
 * The Record Offline Payment form states its purpose once, not three times.
 *
 * The picture review of this screen (2026-12-05, taste 6) named three fixes. Two are chrome:
 *
 *   1. Each section carried a one-line subtitle under its heading — "Select the resident and the
 *      payable invoice being settled", "Specify the collected amount and payment method" — that
 *      repeated what the fields below it already say. Both are gone; the page subtitle (under the
 *      "Record Offline Payment" title) stays, because that is the one place the screen explains
 *      itself.
 *   2. The live reconciliation rail always rendered a full preview card, so before an invoice was
 *      picked the card existed only to say it was empty. It is now a one-line hint until an invoice
 *      is chosen, and the real card only then.
 *
 * This repo has no DOM environment, so these are source-text predicates: they read the page file
 * and pin the shape of the JSX. Every assertion has a negative control that re-adds the thing and
 * proves the guard goes red, so the test cannot pass by reading an unchanged file.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PAGE = readFileSync(join(__dirname, 'new', 'page.tsx'), 'utf8');

/** The rail region: from its comment to the close of the grid that holds it. */
function railBlock(source: string): string {
  const at = source.indexOf('Live Reconciliation Rail');
  if (at < 0) return '';
  const end = source.indexOf('</FormPage>', at);
  return source.slice(at, end < 0 ? at + 4000 : end);
}

/**
 * The rail branch rendered when no invoice is selected: from its `!selectedInvoice` guard up to
 * the `selectedInvoice` branch that follows it.
 */
function emptyRailBranch(source: string): string {
  const rail = railBlock(source);
  const at = rail.indexOf('{!selectedInvoice && (');
  if (at < 0) return '';
  const end = rail.indexOf('{selectedInvoice && (', at);
  return rail.slice(at, end < 0 ? at + 600 : end);
}

/** The subtitle under the "Record Offline Payment" title. */
const PAGE_SUBTITLE = 'Cash, bank transfer, or offline UPI collection linked to an invoice';

/** The one-line hint the rail shows before an invoice is chosen. */
const EMPTY_RAIL_HINT =
  'The settlement preview appears once a resident and their unpaid invoice are chosen.';

describe('the payment form states its purpose once', () => {
  it('drops the Tenant & Obligation section subtitle', () => {
    expect(PAGE).not.toContain('Select the resident and the payable invoice being settled');
  });

  it('drops the Settlement Details section subtitle', () => {
    expect(PAGE).not.toContain('Specify the collected amount and payment method');
  });

  it('keeps the page subtitle under the title', () => {
    expect(PAGE).toContain(`description="${PAGE_SUBTITLE}"`);
  });

  it('goes red on the Tenant & Obligation subtitle coming back (negative control)', () => {
    const back = PAGE.replace(
      '<FormSection title="Tenant & Obligation" icon={<UserRound />}>',
      '<FormSection\n              title="Tenant & Obligation"\n              icon={<UserRound />}\n              description="Select the resident and the payable invoice being settled"\n            >',
    );
    expect(back).not.toBe(PAGE);
    expect(back).toContain('Select the resident and the payable invoice being settled');
  });

  it('goes red on the Settlement Details subtitle coming back (negative control)', () => {
    const back = PAGE.replace(
      '<FormSection title="Settlement Details" icon={<Banknote />} divided>',
      '<FormSection\n              title="Settlement Details"\n              icon={<Banknote />}\n              description="Specify the collected amount and payment method"\n              divided\n            >',
    );
    expect(back).not.toBe(PAGE);
    expect(back).toContain('Specify the collected amount and payment method');
  });

  it('goes red when the page subtitle goes away (negative control)', () => {
    const back = PAGE.split(`description="${PAGE_SUBTITLE}"`).join('description=""');
    expect(back).not.toBe(PAGE);
    expect(back).not.toContain(`description="${PAGE_SUBTITLE}"`);
  });
});

describe('the reconciliation rail is a hint until an invoice is chosen', () => {
  it('renders no surface card in the no-invoice branch', () => {
    const empty = emptyRailBranch(PAGE);
    expect(empty).not.toBe('');
    expect(empty).not.toContain('surfaceCardClass');
  });

  it('shows the one-line hint in the no-invoice branch', () => {
    expect(emptyRailBranch(PAGE)).toContain(EMPTY_RAIL_HINT);
  });

  it('still renders the surface card once an invoice is chosen', () => {
    // The rail keeps the real card; only the empty case changed.
    expect(railBlock(PAGE)).toContain('surfaceCardClass');
  });

  it('goes red on the empty preview card coming back (negative control)', () => {
    const back = PAGE.replace(
      EMPTY_RAIL_HINT,
      `${EMPTY_RAIL_HINT}<div className={clsx(surfaceCardClass, 'sticky top-6 p-5')} />`,
    );
    expect(back).not.toBe(PAGE);
    expect(emptyRailBranch(back)).toContain('surfaceCardClass');
  });

  it('goes red when the hint sentence goes away (negative control)', () => {
    const back = PAGE.split(EMPTY_RAIL_HINT).join('');
    expect(back).not.toBe(PAGE);
    expect(emptyRailBranch(back)).not.toContain(EMPTY_RAIL_HINT);
  });
});
