/**
 * The laundry screens and the office must mean the same day. The office compares a slot date with
 * India's date (apps/api/src/routes/laundry.ts, todayInTZ); the UTC date is yesterday there from
 * 00:00 to 05:30, so a picker that starts from it offers a day the office refuses.
 */
import { afterAll, describe, expect, it, setSystemTime } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { localTodayYmd } from '../../../lib/format';

const zone = process.env.TZ;
afterAll(() => {
  setSystemTime();
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

describe('the laundry screens start from the calendar day, not the UTC day', () => {
  it('gives the Indian date half an hour after Indian midnight', () => {
    process.env.TZ = 'Asia/Kolkata';
    setSystemTime(new Date('2026-12-27T19:00:00Z'));
    expect(localTodayYmd()).toBe('2026-12-28');
  });

  // This repo has no DOM, so the guard reads the page source.
  for (const page of ['page.tsx', 'new/page.tsx']) {
    it(`${page} takes today from localTodayYmd`, () => {
      const source = readFileSync(join(__dirname, page), 'utf8');
      expect(source).toContain('localTodayYmd()');
      expect(source).not.toContain('toISOString().slice(0, 10)');
    });
  }
});
