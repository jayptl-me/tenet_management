/**
 * The mascot must stay ours, stay one drawing for both themes, and stay still when motion is not
 * wanted.
 *
 * Each assertion maps to something Jay constrained on 3 Dec 2026 (A-008) or to a rule that keeps a
 * later edit honest:
 * - "drawn in our own hand" means no borrowed asset, so any external reference fails the guard;
 * - "one asset for both themes" means every colour is `currentColor` or a themed `var()`, never a
 *   literal hex that would only work in light mode;
 * - the motion is declared and is switched off under `prefers-reduced-motion`.
 */
import { describe, expect, it } from 'bun:test';
import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BuildingCat } from './BuildingCat';

const html = renderToStaticMarkup(createElement(Fragment, null, createElement(BuildingCat)));

describe('BuildingCat', () => {
  it('is one inline drawing with nothing borrowed', () => {
    expect(html.match(/<svg/g)?.length ?? 0).toBe(1);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<image');
    expect(html).not.toContain('http');
    expect(html).not.toMatch(/\.(png|jpe?g|webp|gif)/);
  });

  it('takes its colour from the theme it is drawn in, never from a fixed palette', () => {
    const paints = [...html.matchAll(/(?:fill|stroke)="([^"]+)"/g)].map((match) => match[1]);
    expect(paints.length).toBeGreaterThan(0);
    for (const paint of paints) {
      const themed =
        paint === 'none' ||
        paint === 'currentColor' ||
        paint.startsWith('var(--') ||
        // a var() with a fallback is allowed; a bare hex is not
        /^var\(--[a-z0-9-]+, #[0-9a-f]{6}\)$/i.test(paint);
      expect({ paint, themed }).toEqual({ paint, themed: true });
    }
  });

  it('is decoration, so it is not read out to a screen reader', () => {
    expect(html).toContain('aria-hidden="true"');
  });

  it('declares its own motion and switches it off under reduced motion', () => {
    expect(html).toContain('@keyframes tenet-cat-in');
    expect(html).toContain('@keyframes tenet-cat-blink');
    expect(html).toContain('prefers-reduced-motion: reduce');
    const reduced = html.slice(html.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('.tenet-cat-blink');
    expect(reduced).toContain('animation: none');
  });

  it('uses both animations, so neither is dead CSS', () => {
    expect(html).toContain('class="tenet-cat-in"');
    expect(html).toContain('class="tenet-cat-blink"');
  });
});
