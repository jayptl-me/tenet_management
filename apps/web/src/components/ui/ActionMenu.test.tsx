import { fireEvent, render, resetDom, screen } from '@/test-utils/dom';
import { afterEach, describe, expect, it, mock } from 'bun:test';
import { createElement, type ReactNode } from 'react';

const motionCache = new Map<
  string,
  (props: Record<string, unknown> & { children?: ReactNode }) => ReactNode
>();
const motionProxy = new Proxy(
  {},
  {
    get(_target, tag: string) {
      let comp = motionCache.get(tag);
      if (!comp) {
        comp = ({
          children,
          variants: _v,
          initial: _i,
          animate: _a,
          exit: _e,
          transition: _t,
          whileHover: _wh,
          whileTap: _wt,
          ...rest
        }: Record<string, unknown> & { children?: ReactNode }) =>
          createElement(tag, rest, children);
        motionCache.set(tag, comp);
      }
      return comp;
    },
  },
);

mock.module('motion/react', () => ({
  motion: motionProxy,
}));

const { ActionMenu } = await import('./ActionMenu');

describe('ActionMenu (DOM behavioral)', () => {
  afterEach(resetDom);

  it('opens on trigger click, invokes selected item, skips disabled items, and stops row click propagation', async () => {
    const onRowClick = mock(() => {});
    const onView = mock(() => {});
    const onDisabled = mock(() => {});

    render(
      <div onClick={onRowClick}>
        <ActionMenu
          label="Row actions"
          items={[
            { label: 'View details', onClick: onView },
            { label: 'Archived', onClick: onDisabled, disabled: true },
          ]}
        />
      </div>,
    );

    const trigger = screen.getByRole('button', { name: 'Row actions' });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    fireEvent.click(trigger);

    expect(onRowClick).toHaveBeenCalledTimes(0);

    const viewItem = await screen.findByRole('menuitem', { name: 'View details' });
    const disabledItem = screen.getByRole('menuitem', { name: 'Archived' });

    fireEvent.click(disabledItem);
    expect(onDisabled).toHaveBeenCalledTimes(0);

    fireEvent.click(viewItem);
    expect(onView).toHaveBeenCalledTimes(1);
    expect(onRowClick).toHaveBeenCalledTimes(0);
  });

  it('dismisses the menu on Escape', async () => {
    render(<ActionMenu items={[{ label: 'Edit', onClick: () => {} }]} />);

    const trigger = screen.getByRole('button', { name: 'Actions' });
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
    fireEvent.click(trigger);

    expect(Boolean(await screen.findByRole('menuitem', { name: 'Edit' }))).toBe(true);

    fireEvent.keyDown(document.activeElement ?? trigger, { key: 'Escape' });
    expect(Boolean(screen.queryByRole('menuitem', { name: 'Edit' }))).toBe(false);
  });
});
