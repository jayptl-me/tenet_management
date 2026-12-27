/**
 * Shared color scale generation utility.
 * Used by both ThemeProvider and useTheme to produce identical 11-step scales.
 */

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const BRAND_500_INDEX = STEPS.indexOf(500);
const LIGHT_LEVELS = [92, 85, 78, 68, 58, 48, 38, 30, 22, 16, 10];

/**
 * Generate an 11-step color scale from a single hex color.
 * Returns an array of HSL strings mapped to [50, 100, ..., 950].
 */
export function generateColorScale(hex: string): string[] {
  try {
    let h = hex.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(h)) {
      h = h
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (!/^[0-9a-fA-F]{6}$/.test(h)) {
      return Array(11).fill(hex);
    }

    const r = parseInt(h.substring(0, 2), 16) / 255;
    const g = parseInt(h.substring(2, 4), 16) / 255;
    const b = parseInt(h.substring(4, 6), 16) / 255;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const s = max === min ? 0 : l > 0.5 ? (max - min) / (2 - max - min) : (max - min) / (max + min);
    let hDeg = 0;
    if (max !== min) {
      if (max === r) hDeg = ((g - b) / (max - min)) * 60;
      else if (max === g) hDeg = (2 + (b - r) / (max - min)) * 60;
      else hDeg = (4 + (r - g) / (max - min)) * 60;
      if (hDeg < 0) hDeg += 360;
    }

    return LIGHT_LEVELS.map(
      (light) => `hsl(${Math.round(hDeg)}, ${Math.round(s * 100)}%, ${light}%)`,
    );
  } catch {
    return Array(11).fill(hex);
  }
}

function hslToRgb(color: string): [number, number, number] | null {
  const match = /hsl\((\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?)%,\s*(\d+(?:\.\d+)?)%\)/.exec(color);
  if (!match) return null;
  const h = Number(match[1]) / 360;
  const sat = Number(match[2]) / 100;
  const light = Number(match[3]) / 100;
  if (sat === 0) return [light, light, light];
  const hueToRgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  return [hueToRgb(p, q, h + 1 / 3), hueToRgb(p, q, h), hueToRgb(p, q, h - 1 / 3)];
}

function luminance(rgb: [number, number, number]): number {
  const channels = rgb.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(a: number, b: number): number {
  const high = Math.max(a, b);
  const low = Math.min(a, b);
  return (high + 0.05) / (low + 0.05);
}

/** Pick black or white ink for a brand fill, choosing the higher-contrast side. */
export function accessibleBrandInk(brand500: string): '#000000' | '#ffffff' {
  const rgb = hslToRgb(brand500);
  if (!rgb) return '#000000';
  const lum = luminance(rgb);
  return contrastRatio(lum, 0) >= contrastRatio(lum, 1) ? '#000000' : '#ffffff';
}

/**
 * Apply a full 11-step color scale to the document root as inline styles.
 * Also removes any previously set inline brand color steps.
 */
export function applyColorScaleToDOM(
  hex: string,
  root: HTMLElement = document.documentElement,
): void {
  // Remove old custom token inline styles first
  STEPS.forEach((step) => root.style.removeProperty(`--color-brand-${step}`));

  const scale = generateColorScale(hex);
  scale.forEach((color, i) => {
    const step = STEPS[i];
    if (step !== undefined) {
      root.style.setProperty(`--color-brand-${step}`, color);
    }
  });
  root.style.setProperty('--color-on-brand', accessibleBrandInk(scale[BRAND_500_INDEX] ?? hex));
}

/**
 * Remove all custom brand color and font inline styles from the document root.
 */
export function removeCustomStylesFromDOM(root: HTMLElement = document.documentElement): void {
  STEPS.forEach((step) => root.style.removeProperty(`--color-brand-${step}`));
  root.style.removeProperty('--color-on-brand');
  root.style.removeProperty('--font-display');
  root.style.removeProperty('--font-body');
  root.style.removeProperty('--font-mono');
}
