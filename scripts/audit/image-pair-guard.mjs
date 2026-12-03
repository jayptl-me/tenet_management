import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
export function sha(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}
export function meanRgb(file) {
  const out = execFileSync('convert', [file, '-resize', '1x1!', 'txt:-'], { encoding: 'utf8' });
  const m = out.match(/\((\d+(?:\.\d+)?),(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)\)/);
  if (!m) throw new Error(`cannot measure mean colour: ${file}`);
  return m.slice(1, 4).map(Number);
}
export function meanColourDistance(a, b) {
  const x = meanRgb(a),
    y = meanRgb(b);
  return Math.sqrt((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2);
}
export function assertThemePair(light, dark, threshold = 12) {
  if (sha(light) === sha(dark)) throw new Error(`byte-identical theme pair: ${light} ${dark}`);
  const distance = meanColourDistance(light, dark);
  if (distance < threshold)
    throw new Error(
      `theme pair mean colour distance ${distance.toFixed(2)} below ${threshold}: ${light} ${dark}`,
    );
  return distance;
}
