/**
 * The checkbox is ours, not the browser's.
 *
 * Jay, 4 Dec: "each component should open with its proper motion, butter smooth
 * motion ... all of those components properly in our own custom code." The
 * census (U-5) found the checkbox was still the platform control with one
 * `accent-*` class on it, repeated by hand in six places.
 *
 * What this guard pins, at the real declaration site:
 *   1. the real `<input type="checkbox">` stays in the tree for forms and
 *      react-hook-form, but it is `sr-only` - the browser paints nothing;
 *   2. the box and the tick are drawn by us and move on the shared ladder, not
 *      on a duration invented here;
 *   3. half-selected is drawn deliberately (a dash), never left to the native
 *      accent, and never a tick and a dash at once.
 *
 * Negative controls, run by hand when the guard was added: putting the input's
 * old `h-4 w-4` back (making it visible) turns test 1 red; dropping
 * `peer-checked:opacity-100` from the tick turns test 2 red; rendering the tick
 * while `indeterminate` turns test 3 red.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Checkbox, CheckboxBox } from './Checkbox';

function render(props: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(
    createElement(CheckboxBox, { onChange: () => {}, ...props } as never),
  );
}

// The visible box is the span carrying `control-press`; read its exact class
// tokens so a fill utility is matched whole (`bg-(--color-brand-500)`) and not
// confused with a variant (`peer-checked:bg-(--color-brand-500)`).
function drawnBoxTokens(html: string): string[] {
  const match = html.match(/<span\b[^>]*class="([^"]*\bcontrol-press\b[^"]*)"/);
  if (!match) throw new Error('drawn checkbox box not found in markup');
  return match[1].split(/\s+/).filter(Boolean);
}

const SOURCE = readFileSync(join(__dirname, 'Checkbox.tsx'), 'utf8');

describe('the checkbox is drawn in our own hand', () => {
  it('keeps a real input for forms, hidden from the browser paint', () => {
    const html = render();
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('sr-only');
    // The old visible input carried a size and an accent; neither may come back.
    expect(html).not.toContain('accent-(--color-brand-500)');
    expect(html).not.toContain('h-4 w-4 rounded border');
  });

  it('draws the box and the tick, and the tick animates on the shared rung', () => {
    const html = render();
    expect(html).toContain('data-mark="check"');
    // the tick is invisible until the peer input is checked
    expect(html).toContain('peer-checked:opacity-100');
    expect(html).toContain('peer-checked:scale-100');
    // and it moves on the ladder, on the hover rung, never on a new number
    expect(html).toContain('duration-[var(--duration-hover)]');
    expect(html).toContain('ease-[var(--ease-out-soft)]');
    // the box presses like every other control in the product
    expect(html).toContain('control-press');
  });

  it('draws half-selected as a dash, with no tick behind it', () => {
    const html = render({ indeterminate: true, checked: true });
    expect(html).toContain('data-mark="dash"');
    expect(html).not.toContain('data-mark="check"');
  });

  // Why this guard exists (measured on 06d3d1e5, 5 Dec): the half-selected
  // header kept the pale field background because the `indeterminate` class was
  // appended as a second `bg-(--color-brand-500)` that tied on specificity with
  // the base `bg-(--color-field-bg)` and lost on source order. The dash then sat
  // at 1.16:1 (light) and 1.08:1 (dark) - effectively invisible. The box must
  // choose ONE fill by state, never carry two competing `bg-*` utilities.
  it('paints the half-selected box in the brand fill, never the empty field fill', () => {
    const tokens = drawnBoxTokens(render({ indeterminate: true }));
    expect(tokens).toContain('bg-(--color-brand-500)');
    expect(tokens).not.toContain('bg-(--color-field-bg)');
  });

  it('sets the DOM property, because `indeterminate` is not an attribute', () => {
    // The property is what a screen reader reads; React cannot render an
    // attribute for it, so the value must be written onto the node on mount.
    expect(SOURCE).toContain('inputRef.current.indeterminate = indeterminate');
    // and it must not be spread onto the element as an invalid attribute
    expect(SOURCE).not.toContain('{...props} indeterminate');
  });

  it('still renders the labelled field variant on the same box', () => {
    const html = renderToStaticMarkup(
      createElement(Checkbox, { label: 'Active', description: 'Hidden from new tenants' }),
    );
    expect(html).toContain('Active');
    expect(html).toContain('Hidden from new tenants');
    expect(html).toContain('sr-only');
    expect(html).toContain('data-mark="check"');
  });
});
