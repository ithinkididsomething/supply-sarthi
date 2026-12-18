import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getAllOrgScopedQueryKeys,
  getQueryKeysForTable,
  REALTIME_DEBOUNCE_MS,
  REALTIME_SYNC_TABLES,
  useOrgRealtimeSync,
} from '@/hooks/useOrgRealtimeSync';

type PostgresHandler = (payload: unknown) => void;
type SubscribeCallback = (status: string) => void;

const handlers = new Map<string, PostgresHandler>();
let subscribeCb: SubscribeCallback | null = null;
const removeChannelMock = vi.fn();

const mockChannel = {
  on: vi.fn((_event: string, filter: { table: string }, cb: PostgresHandler) => {
    handlers.set(filter.table, cb);
    return mockChannel;
  }),
  subscribe: vi.fn((cb: SubscribeCallback) => {
    subscribeCb = cb;
    cb('SUBSCRIBED');
    return mockChannel;
  }),
};

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    channel: () => mockChannel,
    removeChannel: (...args: unknown[]) => removeChannelMock(...args),
  },
}));

describe('useOrgRealtimeSync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    handlers.clear();
    subscribeCb = null;
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function makeWrapper(client: QueryClient) {
    return function Wrapper({ children }: { children: ReactNode }) {
      return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    };
  }

  it('subscribes to every synced table and invalidates matching keys', () => {
    const client = new QueryClient();
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    renderHook(() => useOrgRealtimeSync('org-1'), { wrapper: makeWrapper(client) });

    for (const table of REALTIME_SYNC_TABLES) {
      expect(handlers.has(table)).toBe(true);
      invalidateSpy.mockClear();

      act(() => {
        handlers.get(table)?.({});
        vi.advanceTimersByTime(REALTIME_DEBOUNCE_MS);
      });

      const expected = getQueryKeysForTable(table, 'org-1');
      expect(invalidateSpy).toHaveBeenCalledTimes(expected.length);
      for (const key of expected) {
        expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: key });
      }
    }
  });

  it('debounces and deduplicates bursts of events within 300ms', () => {
    const client = new QueryClient();
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    renderHook(() => useOrgRealtimeSync('org-1'), { wrapper: makeWrapper(client) });

    act(() => {
      handlers.get('products')?.({});
      handlers.get('batches')?.({});
      handlers.get('stock_balances')?.({});
      handlers.get('stock_movements')?.({});
      vi.advanceTimersByTime(REALTIME_DEBOUNCE_MS - 1);
    });
    expect(invalidateSpy).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    // All four tables share ['inventory'] and ['analytics'] -> exactly 2 refetches
    expect(invalidateSpy).toHaveBeenCalledTimes(2);
  });

  it('invalidates all org-scoped keys on reconnect after disconnect and on online/visibility', () => {
    const client = new QueryClient();
    const invalidateSpy = vi.spyOn(client, 'invalidateQueries');

    const { result } = renderHook(() => useOrgRealtimeSync('org-1'), {
      wrapper: makeWrapper(client),
    });

    expect(result.current).toBe('live');

    act(() => {
      subscribeCb?.('CLOSED');
    });
    expect(result.current).toBe('reconnecting');

    act(() => {
      subscribeCb?.('SUBSCRIBED');
      vi.advanceTimersByTime(REALTIME_DEBOUNCE_MS);
    });
    expect(result.current).toBe('live');
    expect(invalidateSpy).toHaveBeenCalledTimes(getAllOrgScopedQueryKeys('org-1').length);

    invalidateSpy.mockClear();
    act(() => {
      window.dispatchEvent(new Event('online'));
      vi.advanceTimersByTime(REALTIME_DEBOUNCE_MS);
    });
    expect(invalidateSpy).toHaveBeenCalledTimes(getAllOrgScopedQueryKeys('org-1').length);
  });
});
