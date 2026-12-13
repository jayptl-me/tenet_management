import { act, fireEvent, render, resetDom, screen, waitFor } from '@/test-utils/dom';
import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

const pushMock = mock(() => {});

mock.module('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    replace: mock(() => {}),
    back: mock(() => {}),
    prefetch: mock(() => {}),
  }),
}));

mock.module('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children?: ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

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
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: motionProxy,
}));

let queryDataHandler: (path: string) => Promise<unknown> = async () => ({ name: 'Washer 1' });

class MockApiQueryError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'ApiQueryError';
    this.status = status;
  }
}

mock.module('@/lib/query', () => ({
  ApiQueryError: MockApiQueryError,
  errorMessage: (err: unknown) => (err instanceof Error ? err.message : 'Request failed'),
  queryData: (path: string) => queryDataHandler(path),
  queryJson: (path: string) => queryDataHandler(path),
}));

const { CrudFormPage } = await import('./CrudFormPage');

interface MachineValues {
  name: string;
}

const mapMachine = (entity: unknown): MachineValues => ({
  name: (entity as { name: string }).name,
});

function TestEditPage({
  onSubmit,
}: {
  onSubmit: (args: { values: MachineValues; mode: 'create' | 'edit' }) => Promise<void>;
}) {
  const form = useForm<MachineValues>({
    defaultValues: { name: '' },
  });

  return (
    <CrudFormPage<MachineValues>
      title="Edit Washing Machine"
      backHref="/washing-machines"
      redirectTo="/washing-machines"
      mode="edit"
      form={form}
      load={{
        queryKey: ['washing-machine', 'wm-1'],
        path: 'washing-machines/wm-1',
        mapToValues: mapMachine,
      }}
      submit={onSubmit}
    >
      <label htmlFor="machine-name">Machine name</label>
      <input id="machine-name" {...form.register('name')} />
    </CrudFormPage>
  );
}

describe('CrudFormPage', () => {
  afterEach(resetDom);

  beforeEach(() => {
    pushMock.mockClear();
  });

  it('keeps form mounted and preserves dirty edits across a background refetch', async () => {
    let resolveRefetch: ((value: unknown) => void) | null = null;
    let callCount = 0;

    queryDataHandler = () => {
      callCount++;
      if (callCount === 1) {
        return Promise.resolve({ name: 'Washer 1' });
      }
      return new Promise((resolve) => {
        resolveRefetch = resolve;
      });
    };

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const onSubmit = mock(async () => {});

    try {
      render(
        <QueryClientProvider client={queryClient}>
          <TestEditPage onSubmit={onSubmit} />
        </QueryClientProvider>,
      );

      const input = (await screen.findByLabelText('Machine name')) as HTMLInputElement;
      await waitFor(() => {
        expect(input.value).toBe('Washer 1');
      });

      // User makes a dirty edit
      fireEvent.input(input, { target: { value: 'Washer 1 - Edited' } });
      expect(input.value).toBe('Washer 1 - Edited');

      // Trigger a background refetch (isFetching becomes true while isPending stays false)
      const refetchPromise = queryClient.refetchQueries({
        queryKey: ['washing-machine', 'wm-1'],
      });

      await waitFor(() => {
        expect(callCount).toBe(2);
      });

      // Form must stay mounted while background refetch is in flight
      const mountedInput = screen.queryByLabelText('Machine name') as HTMLInputElement | null;
      expect(mountedInput === input).toBe(true);
      expect(mountedInput?.value).toBe('Washer 1 - Edited');

      // Resolve background refetch with fresh server payload
      await act(async () => {
        resolveRefetch?.({ name: 'Washer 1 (Server)' });
        await refetchPromise;
      });

      // Dirty user edit must NOT be overwritten by reset()
      expect(input.value).toBe('Washer 1 - Edited');
    } finally {
      resolveRefetch?.({ name: 'Washer 1' });
      queryClient.clear();
    }
  });

  it('submits form values and navigates to redirectTo', async () => {
    queryDataHandler = async () => ({ name: 'Washer 2' });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const onSubmit = mock(async () => {});

    try {
      render(
        <QueryClientProvider client={queryClient}>
          <TestEditPage onSubmit={onSubmit} />
        </QueryClientProvider>,
      );

      const input = (await screen.findByLabelText('Machine name')) as HTMLInputElement;
      await waitFor(() => {
        expect(input.value).toBe('Washer 2');
      });

      fireEvent.input(input, { target: { value: 'Washer 2 Updated' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

      await waitFor(() => {
        expect(onSubmit).toHaveBeenCalledWith({
          values: { name: 'Washer 2 Updated' },
          mode: 'edit',
        });
      });
      expect(pushMock).toHaveBeenCalledWith('/washing-machines');
    } finally {
      queryClient.clear();
    }
  });
});
