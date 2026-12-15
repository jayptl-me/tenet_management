import {
  act,
  fireEvent,
  render,
  resetDom,
  screen,
  setupDom,
  stubFetch,
  teardownDom,
  waitFor,
} from '@/test-utils/dom';
import { resetNavigationMocks, routerPushMock } from '@/test-utils/mocks';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, mock } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';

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
  beforeAll(() => setupDom());
  afterAll(teardownDom);

  beforeEach(() => {
    resetNavigationMocks();
  });

  afterEach(() => {
    resetDom();
    resetNavigationMocks();
  });

  it('keeps form mounted and preserves dirty edits across a background refetch', async () => {
    let resolveRefetch: ((res: Response) => void) | null = null;
    let callCount = 0;

    stubFetch(() => {
      callCount++;
      if (callCount === 1) {
        return new Response(JSON.stringify({ success: true, data: { name: 'Washer 1' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Promise<Response>((resolve) => {
        resolveRefetch = resolve;
      });
    });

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
        resolveRefetch?.(
          new Response(JSON.stringify({ success: true, data: { name: 'Washer 1 (Server)' } }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }),
        );
        await refetchPromise;
      });

      // Dirty user edit must NOT be overwritten by reset()
      expect(input.value).toBe('Washer 1 - Edited');
    } finally {
      resolveRefetch?.(
        new Response(JSON.stringify({ success: true, data: { name: 'Washer 1' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      );
      queryClient.clear();
    }
  });

  it('submits form values and navigates to redirectTo', async () => {
    stubFetch(
      () =>
        new Response(JSON.stringify({ success: true, data: { name: 'Washer 2' } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );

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
      expect(routerPushMock).toHaveBeenCalledWith('/washing-machines');
    } finally {
      queryClient.clear();
    }
  });
});
