import {
  act,
  fireEvent,
  render,
  resetDom,
  screen,
  setupDom,
  teardownDom,
  waitFor,
} from '@/test-utils/dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, mock } from 'bun:test';
import { StatusTabs } from './StatusTabs';

const sampleTabs = [
  { key: '', label: 'All', count: 12 },
  { key: 'arrived', label: 'On site', count: 5, tone: 'success' as const },
  { key: 'expected', label: 'Expected', count: 7, tone: 'brand' as const },
];

describe('StatusTabs (DOM behavioral)', () => {
  beforeAll(() => setupDom());
  afterAll(teardownDom);
  afterEach(resetDom);

  it('invokes onChange with the clicked tab key including empty string for All', () => {
    const onChange = mock((_key: string) => {});

    const { rerender } = render(
      <StatusTabs tabs={sampleTabs} active="" onChange={onChange} panelId="visitors-panel" />,
    );

    const arrivedTab = screen.getByRole('tab', { name: /On site/i });
    fireEvent.mouseDown(arrivedTab, { button: 0, ctrlKey: false });
    fireEvent.click(arrivedTab);
    expect(onChange).toHaveBeenCalledWith('arrived');

    rerender(
      <StatusTabs
        tabs={sampleTabs}
        active="arrived"
        onChange={onChange}
        panelId="visitors-panel"
      />,
    );

    const allTab = screen.getByRole('tab', { name: /All/i });
    fireEvent.mouseDown(allTab, { button: 0, ctrlKey: false });
    fireEvent.click(allTab);
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('supports keyboard ArrowRight navigation between tabs and renders linked tabpanel children', async () => {
    const onChange = mock((_key: string) => {});

    render(
      <StatusTabs tabs={sampleTabs} active="" onChange={onChange}>
        <p>Visible rows</p>
      </StatusTabs>,
    );

    expect(Boolean(screen.getByRole('tabpanel'))).toBe(true);
    expect(Boolean(screen.getByText('Visible rows'))).toBe(true);

    const allTab = screen.getByRole('tab', { name: /All/i });
    act(() => {
      allTab.focus();
    });
    fireEvent.keyDown(allTab, { key: 'ArrowRight' });

    const arrivedTab = screen.getByRole('tab', { name: /On site/i });
    await waitFor(() => {
      expect(document.activeElement === arrivedTab).toBe(true);
    });
  });
});
