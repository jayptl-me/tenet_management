import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const bannedWrites = [
  'findByIdAndDelete',
  'findOneAndDelete',
  'deleteOne(',
  'deleteMany(',
  '.remove(',
];
const sourceRoots = ['src/routes', 'src/models', 'src/scripts', 'src/lib'];

function scanText(file: string, text: string): string[] {
  const offenders: string[] = [];
  text.split('\n').forEach((line, index) => {
    for (const token of bannedWrites) {
      if (line.includes(token)) {
        offenders.push(
          `${file}:${index + 1}: hard-delete write ${token} is forbidden; void, reverse or archive the record instead`,
        );
      }
    }
  });
  return offenders;
}

function tsFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return tsFiles(path);
    return entry.isFile() && entry.name.endsWith('.ts') ? [path] : [];
  });
}

describe('hard-delete guard', () => {
  it('negative control reports the offending file and line', () => {
    const offenders = scanText('fixture.ts', 'await Invoice.findByIdAndDelete(id);\n');
    expect(offenders).toEqual([
      'fixture.ts:1: hard-delete write findByIdAndDelete is forbidden; void, reverse or archive the record instead',
    ]);
  });

  it('routes, models, scripts and lib contain no hard-delete writes', () => {
    const offenders = sourceRoots.flatMap((root) =>
      tsFiles(root).flatMap((file) => scanText(file, readFileSync(file, 'utf8'))),
    );
    expect(offenders.join('\n')).toBe('');
  });
});
