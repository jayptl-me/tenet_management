import {
  fireEvent,
  render,
  resetDom,
  screen,
  setupDom,
  teardownDom,
  waitFor,
} from '@/test-utils/dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'bun:test';
import { useState } from 'react';

const { useModalFocusTrap } = await import('./useModalFocusTrap');

function ModalHarness() {
  const [open, setOpen] = useState(false);
  const [nestedOpen, setNestedOpen] = useState(false);
  const panelRef = useModalFocusTrap<HTMLDivElement>(open);
  const nestedRef = useModalFocusTrap<HTMLDivElement>(nestedOpen);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open modal
      </button>
      {open && (
        <div ref={panelRef} role="dialog" aria-label="Outer dialog">
          <button type="button">First action</button>
          <button type="button" onClick={() => setNestedOpen(true)}>
            Open nested
          </button>
          <button type="button" onClick={() => setOpen(false)}>
            Close modal
          </button>
        </div>
      )}
      {nestedOpen && (
        <div ref={nestedRef} role="dialog" aria-label="Nested dialog">
          <button type="button" onClick={() => setNestedOpen(false)}>
            Close nested
          </button>
        </div>
      )}
    </div>
  );
}

describe('useModalFocusTrap', () => {
  beforeAll(() => setupDom());
  afterAll(teardownDom);
  afterEach(resetDom);

  it('moves focus inside modal, wraps Tab and Shift+Tab, supports nested traps, and restores focus on close', async () => {
    render(<ModalHarness />);

    const openBtn = screen.getByRole('button', { name: 'Open modal' });
    openBtn.focus();
    fireEvent.click(openBtn);

    const firstBtn = screen.getByRole('button', { name: 'First action' });
    const nestedTrigger = screen.getByRole('button', { name: 'Open nested' });
    const closeBtn = screen.getByRole('button', { name: 'Close modal' });

    await waitFor(() => {
      expect(document.activeElement === firstBtn).toBe(true);
    });

    // Shift+Tab from first wraps to last
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement === closeBtn).toBe(true);

    // Tab from last wraps to first
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement === firstBtn).toBe(true);

    // Open nested trap and verify Tab stays in nested trap
    nestedTrigger.focus();
    fireEvent.click(nestedTrigger);
    const closeNestedBtn = screen.getByRole('button', { name: 'Close nested' });

    await waitFor(() => {
      expect(document.activeElement === closeNestedBtn).toBe(true);
    });

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement === closeNestedBtn).toBe(true);

    // Close nested trap -> restores focus to nestedTrigger
    fireEvent.click(closeNestedBtn);
    expect(document.activeElement === nestedTrigger).toBe(true);

    // Close outer trap -> restores focus to openBtn
    fireEvent.click(closeBtn);
    expect(document.activeElement === openBtn).toBe(true);
  });
});
