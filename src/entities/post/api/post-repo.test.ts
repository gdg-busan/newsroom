import { beforeEach, expect, test, vi } from 'vitest';

const store = vi.hoisted(() => ({
  doc: null as Record<string, unknown> | null,
  updates: [] as unknown[],
}));
vi.mock('@/shared/lib/firebase', () => ({ getDb: () => ({}) }));
vi.mock('firebase/firestore', () => ({
  doc: () => ({}),
  runTransaction: async (_db: unknown, fn: (tx: unknown) => Promise<void>) =>
    fn({
      get: async () => ({ exists: () => store.doc !== null, data: () => store.doc }),
      update: (_ref: unknown, patch: unknown) => store.updates.push(patch),
    }),
  // 쓰지 않는 가져오기
  and: vi.fn(),
  collection: vi.fn(),
  onSnapshot: vi.fn(),
  or: vi.fn(),
  query: vi.fn(),
  updateDoc: vi.fn(),
  where: vi.fn(),
}));

import { makePost } from '../model/factories';
import { StalePostError, updatePostIfUnchanged } from './post-repo';

beforeEach(() => {
  store.doc = null;
  store.updates = [];
});

test('본 시점과 저장된 updatedAt이 같으면 최신 문서로 만든 변경을 쓰고 updatedAt을 갱신한다', async () => {
  store.doc = { ...makePost({ updatedAt: 't1' }) };
  await updatePostIfUnchanged('p1', 't1', (fresh) => ({
    status: fresh.status === 'draft' ? 'rejected' : 'draft',
  }));
  expect(store.updates).toHaveLength(1);
  expect(store.updates[0]).toMatchObject({ status: 'rejected' });
  expect((store.updates[0] as { updatedAt: string }).updatedAt).not.toBe('t1');
});

test('다른 사람이 먼저 고쳐 updatedAt이 다르면 쓰지 않고 StalePostError를 던진다', async () => {
  store.doc = { ...makePost({ updatedAt: 't2' }) };
  await expect(updatePostIfUnchanged('p1', 't1', () => ({ status: 'rejected' }))).rejects.toThrow(
    StalePostError,
  );
  expect(store.updates).toHaveLength(0);
});
