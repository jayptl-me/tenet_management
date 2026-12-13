import {
  fireEvent,
  render,
  resetDom,
  screen,
  setupDom,
  teardownDom,
  waitFor,
} from '@/test-utils/dom';
import '@/test-utils/mocks';
import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';

const { VerifyPaymentModal } = await import('./VerifyPaymentModal');

const sampleTarget = {
  _id: 'pay-1',
  tenantName: 'Asha Rao',
  roomNumber: '204',
  amount: 8500,
  utrNumber: 'UTR99887766',
  screenshotUrl: 'https://example.com/receipt.png',
  paidAt: '2026-12-01T10:30:00.000Z',
  status: 'pending_verification',
  invoiceNumber: 'INV-104',
};

describe('VerifyPaymentModal', () => {
  beforeAll(() => setupDom());
  afterAll(teardownDom);
  afterEach(resetDom);

  it('closes only the zoom overlay on first Escape, restores focus to zoom trigger, and closes modal on second Escape', async () => {
    const onClose = mock(() => {});
    const onDecide = mock(() => {});

    render(
      <VerifyPaymentModal
        target={sampleTarget}
        loading={false}
        onDecide={onDecide}
        onClose={onClose}
      />,
    );

    const zoomTrigger = screen.getByLabelText('Open screenshot full size');
    zoomTrigger.focus();
    fireEvent.click(zoomTrigger);

    const closeZoomBtn = screen.getByLabelText('Close screenshot');
    expect(Boolean(closeZoomBtn)).toBe(true);

    // Focus trap moves focus inside the zoom overlay
    await waitFor(() => {
      expect(document.activeElement === closeZoomBtn).toBe(true);
    });

    // Tab stays trapped inside the zoom overlay
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement === closeZoomBtn).toBe(true);

    // First Escape closes only zoom overlay and restores focus to zoomTrigger
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(0);
    expect(Boolean(screen.queryByLabelText('Close screenshot'))).toBe(false);
    expect(document.activeElement === zoomTrigger).toBe(true);

    // Second Escape closes the modal itself
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('submits trimmed notes on Approve and blocks Escape while loading', () => {
    const onClose = mock(() => {});
    const onDecide = mock(() => {});

    const { rerender } = render(
      <VerifyPaymentModal
        target={sampleTarget}
        loading={false}
        onDecide={onDecide}
        onClose={onClose}
      />,
    );

    const notesInput = screen.getByLabelText(/Verification note/i);
    fireEvent.change(notesInput, { target: { value: '  Matched bank UTR  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Approve/i }));
    expect(onDecide).toHaveBeenCalledWith(true, 'Matched bank UTR');

    rerender(
      <VerifyPaymentModal
        target={sampleTarget}
        loading={true}
        onDecide={onDecide}
        onClose={onClose}
      />,
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(0);
  });
});
