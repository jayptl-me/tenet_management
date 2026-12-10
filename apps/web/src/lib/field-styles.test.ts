import { describe, expect, test } from 'bun:test';
import {
  fieldControlBase,
  fieldControlBorderError,
  fieldControlCompact,
  focusOutlineVisible,
} from './field-styles';

describe('field-styles focus visibility tokens', () => {
  test('focusOutlineVisible uses CSS outline with theme focus tokens', () => {
    expect(focusOutlineVisible).toContain('focus-visible:outline-solid');
    expect(focusOutlineVisible).toContain('focus-visible:outline-[length:var(--focus-ring-width)]');
    expect(focusOutlineVisible).toContain('focus-visible:outline-offset-[var(--focus-ring-offset)]');
    expect(focusOutlineVisible).toContain('focus-visible:outline-[color:var(--focus-ring-color)]');
    expect(focusOutlineVisible).not.toContain('outline-none');
  });

  test('fieldControlBase and fieldControlCompact include focusOutlineVisible without stripping outlines', () => {
    for (const classes of [fieldControlBase, fieldControlCompact]) {
      expect(classes).toContain(focusOutlineVisible);
      expect(classes).not.toContain('focus:outline-none');
      expect(classes).not.toContain('focus-visible:outline-none');
    }
  });

  test('fieldControlBorderError sets danger outline color on focus-visible', () => {
    expect(fieldControlBorderError).toContain('focus-visible:outline-[color:var(--color-danger-400)]');
  });
});
