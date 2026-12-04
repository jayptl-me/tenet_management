/**
 * The 36 pages that use `ResourceSelect` hang a `SearchableSelect` panel under a
 * field, and that panel used to appear and vanish instantly: it was a plain
 * conditional `<div className="motion-pop">`, and `.motion-pop` only animates an
 * element that carries `data-state`, which is a Radix part's job - this panel is
 * not a Radix part, so nothing ever published the attribute and the rule was
 * dead CSS.
 *
 * Two assertions hold the fix down, and they only work together:
 *   1. in the stylesheet, `.motion-pop` really is state-gated (so a panel with
 *      no `data-state` animates nothing at all - this is the failure that was
 *      invisible on 36 pages);
 *   2. in the component, the element that carries `motion-pop` publishes
 *      `open`/`closed` and unmounts only when the exit animation ends, so
 *      nothing can close the panel instantly behind the animation's back.
 *
 * Negative controls, run by hand when the guard was added: removing `data-state`
 * from the panel turns assertion 2 red; adding a second `setIsOpen(false)` on the
 * outside-click handler turns the close-path assertion red.
 */
import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const COMPONENT = readFileSync(join(__dirname, 'SearchableSelect.tsx'), 'utf8');
const CSS = readFileSync(join(__dirname, '../../app/globals.css'), 'utf8');

/** The opening tag of the element that carries the class, read at the declaration site. */
function motionPopTag(source: string): string {
  const at = source.indexOf('className="motion-pop');
  expect(at, 'no element carries motion-pop').toBeGreaterThan(-1);
  const open = source.lastIndexOf('<div', at);
  const close = source.indexOf('>', at);
  return source.slice(open, close);
}

describe('the searchable dropdown opens and closes on the shared ladder', () => {
  it('the stylesheet animates motion-pop only for a stated state', () => {
    expect(CSS).toMatch(/\.motion-pop\[data-state=['"]open['"]\]/);
    expect(CSS).toMatch(/\.motion-pop\[data-state=['"]closed['"]\]/);
    // a bare `.motion-pop { animation: ... }` would make the attribute pointless
    expect(/\.motion-pop\s*\{[^}]*animation/.test(CSS)).toBe(false);
  });

  it('the panel publishes the state those rules read', () => {
    const tag = motionPopTag(COMPONENT);
    expect(tag).toContain("data-state={isClosing ? 'closed' : 'open'}");
    expect(tag).toContain('onAnimationEnd');
  });

  it('every close goes through the closing flag, so none of them is instant', () => {
    // exactly one hard close: the animation-end handler that unmounts the panel
    expect(COMPONENT.match(/setIsOpen\(false\)/g)?.length ?? 0).toBe(1);
    // and all three user-driven closes (outside click, toggle, choose) set the flag
    expect(COMPONENT.match(/setIsClosing\(true\)/g)?.length ?? 0).toBe(3);
  });

  it('unmounts on its own animation, not on a child animation', () => {
    expect(COMPONENT).toContain('event.target === event.currentTarget');
  });
});
