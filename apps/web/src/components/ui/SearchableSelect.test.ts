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
import {
  buildFallbackEndpoint,
  buildSearchEndpoint,
  comboboxKeyAction,
  stripEndpointQuery,
} from './SearchableSelect';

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
    // and all four user-driven closes (outside click, toggle, choose, Escape) set the flag
    expect(COMPONENT.match(/setIsClosing\(true\)/g)?.length ?? 0).toBe(4);
  });

  it('unmounts on its own animation, not on a child animation', () => {
    expect(COMPONENT).toContain('event.target === event.currentTarget');
  });
});

/**
 * The second half of the fix: a keyboard user could open the panel and then had
 * no way to move through or choose an option. `comboboxKeyAction` is the whole
 * model as a pure function - one key plus the active index in, one action out -
 * so it is tested directly; the component's wiring to it is pinned by reading
 * its source, with a negative control for every part, because a model nothing
 * calls is not a fix.
 */
describe('the combobox keyboard model', () => {
  it('closes on Escape', () => {
    expect(comboboxKeyAction('Escape', -1, 4)).toEqual({ type: 'close' });
    expect(comboboxKeyAction('Escape', 2, 4)).toEqual({ type: 'close' });
  });

  it('moves the active option down, starting at the first', () => {
    expect(comboboxKeyAction('ArrowDown', -1, 4)).toEqual({ type: 'move', index: 0 });
    expect(comboboxKeyAction('ArrowDown', 0, 4)).toEqual({ type: 'move', index: 1 });
  });

  it('stops at the end instead of wrapping off the list', () => {
    expect(comboboxKeyAction('ArrowDown', 3, 4)).toEqual({ type: 'move', index: 3 });
  });

  it('moves the active option up, landing on the last from nothing', () => {
    expect(comboboxKeyAction('ArrowUp', -1, 4)).toEqual({ type: 'move', index: 3 });
    expect(comboboxKeyAction('ArrowUp', 2, 4)).toEqual({ type: 'move', index: 1 });
    expect(comboboxKeyAction('ArrowUp', 0, 4)).toEqual({ type: 'move', index: 0 });
  });

  it('selects the highlighted option on Enter, and nothing without one', () => {
    expect(comboboxKeyAction('Enter', 2, 4)).toEqual({ type: 'select', index: 2 });
    expect(comboboxKeyAction('Enter', -1, 4)).toEqual({ type: 'none' });
  });

  it('jumps to either end on Home and End', () => {
    expect(comboboxKeyAction('Home', 2, 4)).toEqual({ type: 'move', index: 0 });
    expect(comboboxKeyAction('End', 1, 4)).toEqual({ type: 'move', index: 3 });
  });

  it('still closes an empty list and ignores the arrows there', () => {
    expect(comboboxKeyAction('Escape', -1, 0)).toEqual({ type: 'close' });
    expect(comboboxKeyAction('ArrowDown', -1, 0)).toEqual({ type: 'none' });
    expect(comboboxKeyAction('Enter', -1, 0)).toEqual({ type: 'none' });
  });

  it('leaves ordinary typing to the search box', () => {
    expect(comboboxKeyAction('a', 0, 4)).toEqual({ type: 'none' });
  });
});

/** The checks, as patterns, so one table proves every part is wired. */
const KEYBOARD = {
  bound: /onKeyDown=\{handleKeyDown\}/,
  model: /comboboxKeyAction\(event\.key, activeIndex, filtered\.length\)/,
  escapeCloses: /action\.type === 'close'[\s\S]{0,160}?closePanel\(\)/,
  escapeRefocuses: /action\.type === 'close'[\s\S]{0,220}?triggerRef\.current\?\.focus\(\)/,
  enterSelects: /filtered\[action\.index\][\s\S]{0,60}?handleSelect\(/,
  activeDescendant: /aria-activedescendant=\{/,
  comboboxRole: /role="combobox"/,
  listboxControl: /aria-controls=\{listboxId\}/,
  listboxId: /id=\{listboxId\}/,
  optionIds: /id=\{optionId\(index\)\}/,
} as const;

/** Which parts of the model the component fails to use; empty means all wired. */
function missingWiring(source: string): string[] {
  return Object.entries(KEYBOARD)
    .filter(([, pattern]) => !pattern.test(source))
    .map(([name]) => name);
}

describe('the keyboard model is wired to the control', () => {
  it('binds every part of it', () => {
    expect(missingWiring(COMPONENT)).toEqual([]);
  });

  it('goes red when the handler is unbound (negative control)', () => {
    const unbound = COMPONENT.replace('onKeyDown={handleKeyDown}', '');
    expect(unbound).not.toBe(COMPONENT);
    expect(missingWiring(unbound)).toEqual(['bound']);
  });

  it('goes red when Escape stops closing (negative control)', () => {
    const noClose = COMPONENT.replace(
      'closePanel();\n        triggerRef.current?.focus();',
      'return;',
    );
    expect(noClose).not.toBe(COMPONENT);
    expect(missingWiring(noClose)).toEqual(['escapeCloses', 'escapeRefocuses']);
  });
});

describe('SearchableSelect URL construction and query-string safety', () => {
  it('strips query parameters and leading slashes from endpoints', () => {
    expect(stripEndpointQuery('tenants?isActive=true')).toBe('tenants');
    expect(stripEndpointQuery('/rooms?isActive=true&floorId=123')).toBe('rooms');
    expect(stripEndpointQuery('floors')).toBe('floors');
    expect(stripEndpointQuery('   ')).toBe('');
  });

  it('appends search safely alongside existing query parameters', () => {
    expect(buildSearchEndpoint('tenants?isActive=true', 'Aarav')).toBe(
      'tenants?isActive=true&search=Aarav',
    );
    expect(buildSearchEndpoint('tenants?isActive=true', '  204  ')).toBe(
      'tenants?isActive=true&search=204',
    );
    expect(buildSearchEndpoint('tenants?isActive=true', '   ')).toBe('tenants?isActive=true');
    expect(buildSearchEndpoint('tenants', 'Room 101')).toBe('tenants?search=Room+101');
  });

  it('adds compact=true to rooms endpoints unless already specified', () => {
    expect(buildSearchEndpoint('rooms?isActive=true', '')).toBe('rooms?isActive=true&compact=true');
    expect(buildSearchEndpoint('rooms?isActive=true', '204')).toBe(
      'rooms?isActive=true&search=204&compact=true',
    );
    expect(buildSearchEndpoint('rooms?compact=false', '204')).toBe(
      'rooms?compact=false&search=204',
    );
  });

  it('builds query-stripped fallback paths for _id and userId pickers', () => {
    expect(buildFallbackEndpoint('rooms?isActive=true', '507f1f77bcf86cd799439011', '_id')).toBe(
      'rooms/507f1f77bcf86cd799439011',
    );
    expect(buildFallbackEndpoint('tenants?isActive=true', '507f1f77bcf86cd799439012', '_id')).toBe(
      'tenants/507f1f77bcf86cd799439012',
    );
    expect(
      buildFallbackEndpoint('tenants?isActive=true', '507f1f77bcf86cd799439013', 'userId'),
    ).toBe('tenants?userIds=507f1f77bcf86cd799439013&limit=1');
    expect(buildFallbackEndpoint('rooms?isActive=true', '', '_id')).toBe('');
  });

  it('wires 250ms debounce, AbortController cancellation, and meta.total truncation footer', () => {
    expect(COMPONENT).toContain('new AbortController()');
    expect(COMPONENT).toContain('controller.abort()');
    expect(COMPONENT).toContain('signal: controller.signal');
    expect(COMPONENT).toContain('250');
    expect(COMPONENT).toContain('totalCount !== null && totalCount > filtered.length');
  });
});
