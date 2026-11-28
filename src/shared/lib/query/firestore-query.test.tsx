import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, test, vi } from 'vitest';
import { useFirestoreQuery } from './firestore-query';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

test('useFirestoreQuery는 구독 데이터를 캐시에 넣고 언마운트 시 끊는다', async () => {
  const unsub = vi.fn();
  let push!: (v: number) => void;
  const { result, unmount } = renderHook(
    () =>
      useFirestoreQuery<number>(['n'], (onData) => {
        push = onData;
        return unsub;
      }),
    { wrapper },
  );
  act(() => push(1));
  await waitFor(() => expect(result.current.data).toBe(1));
  act(() => push(2));
  await waitFor(() => expect(result.current.data).toBe(2));
  unmount();
  expect(unsub).toHaveBeenCalledOnce();
});
