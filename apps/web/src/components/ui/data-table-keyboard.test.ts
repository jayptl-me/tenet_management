import { describe, expect, it } from 'bun:test';
import { isFromNestedInteractive } from './DataTable';

function makeNode(matchesInteractive: boolean, ancestor?: ReturnType<typeof makeNode>) {
  const node = {
    closest(selector: string) {
      if (selector.includes('button') && matchesInteractive) {
        return node;
      }
      return ancestor ? ancestor.closest(selector) : null;
    },
  };
  return node;
}

describe('isFromNestedInteractive', () => {
  it('returns false when target is the row/card itself (even if card has role="button")', () => {
    const mobileCard = makeNode(true);
    expect(
      isFromNestedInteractive({
        target: mobileCard as unknown as EventTarget,
        currentTarget: mobileCard as unknown as EventTarget,
      }),
    ).toBe(false);
  });

  it('returns false when target is a non-interactive descendant inside a mobile card', () => {
    const mobileCard = makeNode(true);
    const labelSpan = makeNode(false, mobileCard);
    expect(
      isFromNestedInteractive({
        target: labelSpan as unknown as EventTarget,
        currentTarget: mobileCard as unknown as EventTarget,
      }),
    ).toBe(false);
  });

  it('returns true when target is a nested interactive control inside a row or card', () => {
    const row = makeNode(false);
    const nestedButton = makeNode(true, row);
    const iconInsideButton = makeNode(false, nestedButton);

    expect(
      isFromNestedInteractive({
        target: nestedButton as unknown as EventTarget,
        currentTarget: row as unknown as EventTarget,
      }),
    ).toBe(true);

    expect(
      isFromNestedInteractive({
        target: iconInsideButton as unknown as EventTarget,
        currentTarget: row as unknown as EventTarget,
      }),
    ).toBe(true);
  });
});
