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

test('첫 응답보다 먼저 온 구독 오류도 오류 상태로 보인다', async () => {
  const { result } = renderHook(
    () =>
      useFirestoreQuery<number>(['early-error'], (_onData, onError) => {
        onError(new Error('boom'));
        return () => {};
      }),
    { wrapper },
  );
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.error?.message).toBe('boom');
});

test('첫 데이터 뒤에 온 구독 오류도 오류 상태로 보인다', async () => {
  let push!: (v: number) => void;
  let fail!: (e: Error) => void;
  const { result } = renderHook(
    () =>
      useFirestoreQuery<number>(['late-error'], (onData, onError) => {
        push = onData;
        fail = onError;
        return () => {};
      }),
    { wrapper },
  );
  act(() => push(1));
  await waitFor(() => expect(result.current.data).toBe(1));
  act(() => fail(new Error('later')));
  await waitFor(() => expect(result.current.isError).toBe(true));
});
