import { beforeEach, expect, test, vi } from 'vitest';
import { makePost } from '@/entities/post';

const NOW = Date.now();
const ref = (...path: string[]) => ({ path: path.join('/') });
let posts: ReturnType<typeof makePost>[];
const tx = {
  get: vi.fn(async (r: { path: string }): Promise<unknown> => {
    if (r.path.startsWith('events/'))
      return { exists: () => true, data: () => ({ title: '예시 행사' }) };
    const { id, ...data } = posts.find((p) => `posts/${p.id}` === r.path) as (typeof posts)[number];
    return { exists: () => true, id, data: () => data };
  }),
  update: vi.fn(),
  delete: vi.fn(),
};

vi.mock('@/shared/lib/firebase', () => ({ getDb: () => ({}) }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, name: string) => name,
  query: (name: string) => name,
  where: vi.fn(),
  doc: (_db: unknown, ...path: string[]) => ref(...path),
  getDocs: (name: string) =>
    Promise.resolve({
      docs:
        name === 'posts'
          ? posts.map((p) => ({ id: p.id, ref: ref('posts', p.id) }))
          : name === 'meetings'
            ? [{ id: 'm1', ref: ref('meetings', 'm1') }]
            : [{ id: 't1', ref: ref('tasks', 't1') }],
    }),
  runTransaction: (_db: unknown, fn: (t: typeof tx) => unknown) => fn(tx),
}));

import { deleteEvent } from './delete-event';

const locked = { instagram: null, threads: null, lockedBy: 'run', lockedUntil: '' };

beforeEach(() => {
  vi.clearAllMocks();
  posts = [makePost({ id: 'draft', status: 'draft' }), makePost({ id: 'done', status: 'posted' })];
});

test('미게시 글은 지우고 게시 글은 행사 이름을 남기며 회의·할 일은 연결만 끊는다', async () => {
  expect(await deleteEvent('e1')).toBe('deleted');
  expect(tx.delete).toHaveBeenCalledWith({ path: 'posts/draft' });
  expect(tx.update).toHaveBeenCalledWith({ path: 'posts/done' }, { eventTitle: '예시 행사' });
  expect(tx.update).toHaveBeenCalledWith({ path: 'meetings/m1' }, { eventId: null });
  expect(tx.update).toHaveBeenCalledWith({ path: 'tasks/t1' }, { eventId: null });
  expect(tx.delete).toHaveBeenCalledWith({ path: 'events/e1' });
  expect(tx.delete).toHaveBeenCalledWith({ path: 'events/e1/private/ops' });
});

test('게시 잠금이 걸린 글이 있으면 아무것도 지우지 않는다', async () => {
  posts.push(
    makePost({
      id: 'busy',
      status: 'approved',
      publish: { ...locked, lockedUntil: new Date(NOW + 60_000).toISOString() },
    }),
  );
  expect(await deleteEvent('e1')).toBe('locked');
  expect(tx.delete).not.toHaveBeenCalled();
  expect(tx.update).not.toHaveBeenCalled();
});

test('지난 잠금은 막지 않는다', async () => {
  posts.push(
    makePost({
      id: 'old',
      status: 'approved',
      publish: { ...locked, lockedUntil: new Date(NOW - 60_000).toISOString() },
    }),
  );
  expect(await deleteEvent('e1')).toBe('deleted');
});

test('설문 문서도 함께 지운다', async () => {
  await deleteEvent('e1');
  expect(tx.delete).toHaveBeenCalledWith({ path: 'surveys/e1' });
});
