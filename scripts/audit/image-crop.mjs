import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function readPngDimensions(filePath) {
  const buf = readFileSync(filePath);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error(`not a valid PNG file: ${filePath}`);
  }
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

export function isBinaryAvailable(binary) {
  const result = spawnSync(binary, ['-version'], {
    stdio: 'ignore',
    shell: false,
  });
  return !result.error && result.status === 0;
}

export function assertImageMagickAvailable() {
  const missing = ['identify', 'convert'].filter((bin) => !isBinaryAvailable(bin));
  if (missing.length > 0) {
    throw new Error(
      `ImageMagick binary not found (${missing.join(', ')}). ` +
        'Install ImageMagick (macOS: `brew install imagemagick`, Ubuntu/Debian: `sudo apt-get install imagemagick`) ' +
        'or use captureClippedScreenshot() which crops via Playwright clip bounds without ImageMagick.',
    );
  }
}

/**
 * Captures a full-height screenshot clipped to `maxWidth` using Playwright's
 * native `clip` option, avoiding external ImageMagick `identify`/`convert` calls.
 */
export async function captureClippedScreenshot(page, filePath, maxWidth) {
  const viewport = page.viewportSize?.() ?? { width: maxWidth, height: 900 };
  const dims = await page
    .evaluate(() => ({
      width: Math.max(
        document.documentElement?.scrollWidth ?? 0,
        document.body?.scrollWidth ?? 0,
        window.innerWidth ?? 0,
      ),
      height: Math.max(
        document.documentElement?.scrollHeight ?? 0,
        document.body?.scrollHeight ?? 0,
        window.innerHeight ?? 0,
      ),
    }))
    .catch(() => ({ width: viewport.width, height: viewport.height }));

  const clipWidth = Math.max(1, Math.min(dims.width || viewport.width, maxWidth));
  const clipHeight = Math.max(1, dims.height || viewport.height);

  await page.screenshot({
    path: filePath,
    clip: { x: 0, y: 0, width: clipWidth, height: clipHeight },
  });

  return statSync(filePath).size;
}
