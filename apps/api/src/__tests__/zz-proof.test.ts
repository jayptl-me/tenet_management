import { expect, test } from 'bun:test';

test('proof: this test must fail', () => {
  const n: number = 'not a number';
  expect(n).toBe(1);
});
