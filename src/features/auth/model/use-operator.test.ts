import { act, renderHook, waitFor } from '@testing-library/react';
import type { User } from 'firebase/auth';
import { expect, test, vi } from 'vitest';
import { useOperator } from './use-operator';

let emit: (u: Partial<User> | null) => void = () => {};
const lookups: Array<(allowlist: string[]) => void> = [];

vi.mock('@/shared/lib/firebase', () => ({ getClientAuth: () => ({}), getDb: () => ({}) }));
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_: unknown, cb: (u: Partial<User> | null) => void) => {
    emit = cb;
    return () => {};
  },
}));
vi.mock('firebase/firestore', () => ({
  doc: () => ({}),
  getDoc: () =>
    new Promise((resolve) => lookups.push((allowlist) => resolve({ data: () => ({ allowlist }) }))),
}));

test('늦게 끝난 이전 인증 이벤트의 조회가 최신 상태를 덮지 않는다', async () => {
  const { result } = renderHook(() => useOperator());
  emit({ email: 'a@gdg.dev', getIdToken: async () => 't' });
  emit(null);
  await waitFor(() => expect(result.current.status).toBe('signedOut'));
  await act(async () => lookups[0](['a@gdg.dev']));
  expect(result.current.status).toBe('signedOut');
});

test('허용 목록에 있으면 ok', async () => {
  const { result } = renderHook(() => useOperator());
  emit({ email: 'a@gdg.dev', getIdToken: async () => 't' });
  await act(async () => lookups.at(-1)?.(['a@gdg.dev']));
  await waitFor(() => expect(result.current.status).toBe('ok'));
});
