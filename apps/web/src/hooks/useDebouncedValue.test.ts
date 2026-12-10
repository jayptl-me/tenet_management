import { describe, expect, it } from 'bun:test';
import {
  DEFAULT_DEBOUNCE_DELAY_MS,
  createDebouncedController,
  normalizeDebouncedValue,
} from './useDebouncedValue';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('useDebouncedValue', () => {
  it('uses a 300ms default delay', () => {
    expect(DEFAULT_DEBOUNCE_DELAY_MS).toBe(300);
  });

  it('trims string values by default and preserves non-strings', () => {
    expect(normalizeDebouncedValue('  rahul  ', true)).toBe('rahul');
    expect(normalizeDebouncedValue('  rahul  ', false)).toBe('  rahul  ');
    expect(normalizeDebouncedValue(42, true)).toBe(42);
  });

  it('coalesces rapid keystrokes into a single commit after the delay', async () => {
    const commits: string[] = [];
    const controller = createDebouncedController('', (v) => commits.push(v), { delay: 40 });

    const term = 'ramesh1234';
    for (let i = 1; i <= term.length; i++) {
      controller.update(term.slice(0, i));
      await sleep(5);
    }

    // Nothing committed while typing
    expect(commits).toEqual([]);
    expect(controller.value).toBe('');

    // Commits once after pausing past the delay
    await sleep(60);
    expect(commits).toEqual(['ramesh1234']);
    expect(controller.value).toBe('ramesh1234');
  });

  it('ignores whitespace-only changes that normalize to the same trimmed value', async () => {
    const commits: string[] = [];
    const controller = createDebouncedController('raj', (v) => commits.push(v), { delay: 25 });

    controller.update('  raj  ');
    await sleep(45);

    expect(commits).toEqual([]);
    expect(controller.value).toBe('raj');
  });

  it('cancels pending timers on cleanup', async () => {
    const commits: string[] = [];
    const controller = createDebouncedController('', (v) => commits.push(v), { delay: 30 });

    controller.update('pending');
    controller.cancel();
    await sleep(50);

    expect(commits).toEqual([]);
    expect(controller.value).toBe('');
  });
});
