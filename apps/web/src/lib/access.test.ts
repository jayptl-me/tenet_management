import { describe, expect, it } from 'bun:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { ApiQueryError } from '@/lib/query';
import { isForbiddenQueryError } from '@/lib/access';

describe('access denial authority', () => {
  it('uses FORBIDDEN even when the human message does not carry the old English phrase', () => {
    const error = new ApiQueryError(
      'You do not have permission to view this page.',
      'FORBIDDEN',
      403,
    );
    expect(isForbiddenQueryError(error)).toBe(true);
  });

  it('does not treat the old sentence as authority without the machine code', () => {
    const error = new Error('Admin access required.');
    expect(isForbiddenQueryError(error)).toBe(false);
  });

  it('keeps denial decisions in admin pages away from message matching', () => {
    const root = new URL('../app/(admin)', import.meta.url).pathname;
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.tsx')) files.push(path);
      }
    };
    walk(root);
    const offenders = files.filter((file) => {
      const source = readFileSync(file, 'utf8');
      return /accessDenied\s*=[^;]*(errorMessage|toLowerCase|includes)/s.test(source);
    });
    expect(offenders).toEqual([]);
  });
});
