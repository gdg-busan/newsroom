import { expect, test, vi } from 'vitest';

vi.mock('@/shared/lib/firebase', () => ({ getDb: () => ({}) }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  query: vi.fn(),
  orderBy: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  onSnapshot: (_q: unknown, next: (s: unknown) => void) => {
    next({ docs: [{ id: 'e1', data: () => ({ title: 1 }) }] });
    return () => {};
  },
}));

import { subscribeEvents } from './event-repo';

test('스키마에 맞지 않는 문서는 onError로 알린다', () => {
  const onData = vi.fn();
  const onError = vi.fn();
  subscribeEvents(onData, onError);
  expect(onData).not.toHaveBeenCalled();
  expect(onError).toHaveBeenCalledOnce();
});
