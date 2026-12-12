import { describe, expect, test } from 'bun:test';
import {
  accessibleBrandInk,
  applyColorScaleToDOM,
  generateColorScale,
  removeCustomStylesFromDOM,
} from './colorScale';

const EXPECTED_LIGHT_LEVELS = [92, 85, 78, 68, 58, 48, 38, 30, 22, 16, 10] as const;
const EXPECTED_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;

function createFakeRoot() {
  const properties = new Map<string, string>();
  const root = {
    style: {
      setProperty(name: string, value: string) {
        properties.set(name, value);
      },
      removeProperty(name: string) {
        properties.delete(name);
        return '';
      },
      getPropertyValue(name: string) {
        return properties.get(name) ?? '';
      },
    },
  } as unknown as HTMLElement;
  return { root, properties };
}

describe('generateColorScale', () => {
  test('emits valid neutral hsl(0, 0%, <light>%) tokens for grayscale hex inputs', () => {
    const expected = EXPECTED_LIGHT_LEVELS.map((light) => `hsl(0, 0%, ${light}%)`);
    for (const hex of ['#808080', '#000000', '#ffffff']) {
      const scale = generateColorScale(hex);
      expect(scale).toHaveLength(11);
      expect(scale).toEqual(expected);
      expect(scale.some((token) => token.includes('NaN'))).toBe(false);
    }
  });

  test('expands 3-char shorthand hex inputs to their 6-char equivalents', () => {
    expect(generateColorScale('#fff')).toEqual(generateColorScale('#ffffff'));
    expect(generateColorScale('#abc')).toEqual(generateColorScale('#aabbcc'));
    expect(generateColorScale('#09c')).toEqual(generateColorScale('#0099cc'));
    expect(generateColorScale('  #AbC  ')).toEqual(generateColorScale('#aabbcc'));
  });

  test('returns a safe fallback without NaN for invalid hex inputs', () => {
    for (const invalid of ['invalid', '', '#gggggg', '#12345', '#1234567']) {
      const scale = generateColorScale(invalid);
      expect(scale).toHaveLength(11);
      expect(scale).toEqual(Array(11).fill(invalid));
      expect(scale.some((token) => token.includes('NaN'))).toBe(false);
    }
  });

  test('preserves valid 6-char chromatic hex scales', () => {
    const amber = generateColorScale('#f59e0b');
    expect(amber).toEqual(EXPECTED_LIGHT_LEVELS.map((light) => `hsl(38, 92%, ${light}%)`));

    const blue = generateColorScale('#2563eb');
    expect(blue).toEqual(EXPECTED_LIGHT_LEVELS.map((light) => `hsl(221, 83%, ${light}%)`));
  });
});

describe('applyColorScaleToDOM and removeCustomStylesFromDOM', () => {
  test('computes --color-on-brand from rung 500 instead of rung 400', () => {
    for (const hex of ['#2563eb', '#dc2626']) {
      const { root, properties } = createFakeRoot();
      applyColorScaleToDOM(hex, root);

      const scale = generateColorScale(hex);
      for (let i = 0; i < EXPECTED_STEPS.length; i += 1) {
        expect(properties.get(`--color-brand-${EXPECTED_STEPS[i]}`)).toBe(scale[i]);
      }

      // Rung 500 (index 5, 48% lightness) requires white ink; rung 400 (index 4) picked #000000.
      expect(properties.get('--color-on-brand')).toBe('#ffffff');
      expect(properties.get('--color-on-brand')).toBe(accessibleBrandInk(scale[5]));
    }
  });

  test('applies valid grayscale scale tokens and readable ink for #808080', () => {
    const { root, properties } = createFakeRoot();
    applyColorScaleToDOM('#808080', root);

    expect(properties.get('--color-brand-500')).toBe('hsl(0, 0%, 48%)');
    expect(properties.get('--color-on-brand')).toBe('#000000');
  });

  test('chooses black ink for bright amber brand color', () => {
    const { root, properties } = createFakeRoot();
    applyColorScaleToDOM('#f59e0b', root);

    expect(properties.get('--color-brand-500')).toBe('hsl(38, 92%, 48%)');
    expect(properties.get('--color-on-brand')).toBe('#000000');
  });

  test('removes all custom brand color and font tokens from the root element', () => {
    const { root, properties } = createFakeRoot();
    applyColorScaleToDOM('#2563eb', root);
    root.style.setProperty('--font-display', 'Syne, sans-serif');
    root.style.setProperty('--font-body', 'Inter, sans-serif');
    root.style.setProperty('--font-mono', 'JetBrains Mono, monospace');

    removeCustomStylesFromDOM(root);

    for (const step of EXPECTED_STEPS) {
      expect(properties.has(`--color-brand-${step}`)).toBe(false);
    }
    expect(properties.has('--color-on-brand')).toBe(false);
    expect(properties.has('--font-display')).toBe(false);
    expect(properties.has('--font-body')).toBe(false);
    expect(properties.has('--font-mono')).toBe(false);
  });
});
