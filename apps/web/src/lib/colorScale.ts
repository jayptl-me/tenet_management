/**
 * Shared color scale generation utility.
 * Used by both ThemeProvider and useTheme to produce identical 11-step scales
 * plus WCAG 2.2 AA-compliant semantic solid and text tokens.
 */

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const LIGHT_LEVELS = [92, 85, 78, 68, 58, 48, 38, 30, 22, 16, 10];
const SEMANTIC_BRAND_TOKENS = [
  '--color-brand-solid',
  '--color-brand-solid-hover',
  '--color-on-brand-solid',
  '--color-brand-text',
] as const;

const MIN_AA_CONTRAST = 4.6; // Slight margin above 4.5:1 WCAG 2.2 SC 1.4.3 threshold
const LIGHT_SURFACE_WORST_CASE = '#e3e6eb'; // Darkest light card surface (neumorphic)
const DARK_SURFACE_WORST_CASE = '#1c1917'; // Lightest dark card surface (brutalist)

export interface AccessibleBrandTokens {
  solid: string;
  solidHover: string;
  onSolid: string;
  text: string;
}

function parseHexToRgb(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, '');
  const normalized =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : cleaned;
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;
  return [
    parseInt(normalized.slice(0, 2), 16) / 255,
    parseInt(normalized.slice(2, 4), 16) / 255,
    parseInt(normalized.slice(4, 6), 16) / 255,
  ];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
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
  return [hDeg, s, l];
}

function hslToRgb(hDeg: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hDeg / 60) % 2) - 1));
  const m = l - c / 2;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hDeg < 60) [r1, g1, b1] = [c, x, 0];
  else if (hDeg < 120) [r1, g1, b1] = [x, c, 0];
  else if (hDeg < 180) [r1, g1, b1] = [0, c, x];
  else if (hDeg < 240) [r1, g1, b1] = [0, x, c];
  else if (hDeg < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  return [r1 + m, g1 + m, b1 + m];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v * 255)))
      .toString(16)
      .padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`;
}

function relativeLuminance(r: number, g: number, b: number): number {
  const linearize = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatioRgb(rgbA: [number, number, number], rgbB: [number, number, number]): number {
  const lA = relativeLuminance(...rgbA);
  const lB = relativeLuminance(...rgbB);
  const lighter = Math.max(lA, lB);
  const darker = Math.min(lA, lB);
  return (lighter + 0.05) / (darker + 0.05);
}

function hslToHex(hDeg: number, s: number, lPercent: number): string {
  const [r, g, b] = hslToRgb(hDeg, s, lPercent / 100);
  return rgbToHex(r, g, b);
}

/**
 * Compute WCAG 2.2 AA-compliant semantic brand tokens for any valid hex color.
 * Preserves the input hue and saturation while calibrating lightness so:
 * - --color-on-brand-solid (#ffffff) on --color-brand-solid and --color-brand-solid-hover >= 4.5:1
 * - --color-brand-text on light or dark page/card surfaces >= 4.5:1
 */
export function computeAccessibleBrandTokens(
  hex: string,
  mode: 'light' | 'dark' = 'light',
): AccessibleBrandTokens {
  const rgb = parseHexToRgb(hex);
  if (!rgb) {
    return {
      solid: '#4f46e5',
      solidHover: '#4338ca',
      onSolid: '#ffffff',
      text: mode === 'dark' ? '#a5b4fc' : '#4338ca',
    };
  }

  const [hDeg, s, l] = rgbToHsl(...rgb);
  const whiteRgb: [number, number, number] = [1, 1, 1];
  const baseL = Math.round(l * 100);

  // Calibrate solid button background for white ink (>= 4.5:1)
  let solidL = Math.min(baseL, 50);
  while (solidL > 0 && contrastRatioRgb(hslToRgb(hDeg, s, solidL / 100), whiteRgb) < MIN_AA_CONTRAST) {
    solidL -= 1;
  }

  // Hover state shifts slightly darker while staying >= 4.5:1 against white ink
  let hoverL = Math.max(4, solidL - 6);
  if (hoverL === solidL) {
    hoverL = Math.min(50, solidL + 6);
    while (
      hoverL > solidL &&
      contrastRatioRgb(hslToRgb(hDeg, s, hoverL / 100), whiteRgb) < MIN_AA_CONTRAST
    ) {
      hoverL -= 1;
    }
  }

  // Calibrate brand text token for page/card surfaces in the active mode
  let textHex: string;
  if (mode === 'dark') {
    const darkSurfaceRgb = parseHexToRgb(DARK_SURFACE_WORST_CASE)!;
    let textL = Math.max(baseL, 62);
    while (
      textL < 96 &&
      contrastRatioRgb(hslToRgb(hDeg, s, textL / 100), darkSurfaceRgb) < MIN_AA_CONTRAST
    ) {
      textL += 1;
    }
    textHex = hslToHex(hDeg, s, textL);
  } else {
    const lightSurfaceRgb = parseHexToRgb(LIGHT_SURFACE_WORST_CASE)!;
    let textL = Math.min(baseL, 46);
    while (
      textL > 4 &&
      contrastRatioRgb(hslToRgb(hDeg, s, textL / 100), lightSurfaceRgb) < MIN_AA_CONTRAST
    ) {
      textL -= 1;
    }
    textHex = hslToHex(hDeg, s, textL);
  }

  return {
    solid: hslToHex(hDeg, s, solidL),
    solidHover: hslToHex(hDeg, s, hoverL),
    onSolid: '#ffffff',
    text: textHex,
  };
}

/**
 * Generate an 11-step color scale from a single hex color.
 * Returns an array of HSL strings mapped to [50, 100, ..., 950].
 */
export function generateColorScale(hex: string): string[] {
  const rgb = parseHexToRgb(hex);
  if (!rgb) {
    return Array(11).fill(hex);
  }
  const [hDeg, s] = rgbToHsl(...rgb);
  return LIGHT_LEVELS.map(
    (light) => `hsl(${Math.round(hDeg)}, ${Math.round(s * 100)}%, ${light}%)`,
  );
}

/**
 * Apply a full 11-step color scale and AA-safe semantic brand tokens
 * to the document root as inline styles.
 */
export function applyColorScaleToDOM(
  hex: string,
  root: HTMLElement = document.documentElement,
): void {
  // Remove old custom token inline styles first
  STEPS.forEach((step) => root.style.removeProperty(`--color-brand-${step}`));
  SEMANTIC_BRAND_TOKENS.forEach((token) => root.style.removeProperty(token));

  const scale = generateColorScale(hex);
  scale.forEach((color, i) => {
    const step = STEPS[i];
    if (step !== undefined) {
      root.style.setProperty(`--color-brand-${step}`, color);
    }
  });

  const mode = root.getAttribute('data-mode') === 'dark' ? 'dark' : 'light';
  const semantic = computeAccessibleBrandTokens(hex, mode);
  root.style.setProperty('--color-brand-solid', semantic.solid);
  root.style.setProperty('--color-brand-solid-hover', semantic.solidHover);
  root.style.setProperty('--color-on-brand-solid', semantic.onSolid);
  root.style.setProperty('--color-brand-text', semantic.text);
}

/**
 * Remove all custom brand color, semantic brand, and font inline styles from the document root.
 */
export function removeCustomStylesFromDOM(root: HTMLElement = document.documentElement): void {
  STEPS.forEach((step) => root.style.removeProperty(`--color-brand-${step}`));
  SEMANTIC_BRAND_TOKENS.forEach((token) => root.style.removeProperty(token));
  root.style.removeProperty('--font-display');
  root.style.removeProperty('--font-body');
  root.style.removeProperty('--font-mono');
}
