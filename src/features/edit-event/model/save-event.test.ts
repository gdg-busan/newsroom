import { expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost } from '@/entities/post';

const batch = { set: vi.fn(), update: vi.fn(), commit: vi.fn(() => Promise.resolve()) };
const posts = [
  makePost({ id: 'p1', status: 'approved', usedFields: ['date'] }),
  makePost({ id: 'p2', status: 'needsRecheck', usedFields: ['date'] }),
  makePost({ id: 'p3', status: 'posted', usedFields: ['date'] }),
];

vi.mock('@/shared/lib/firebase', () => ({ getDb: () => ({}) }));
vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  query: vi.fn(),
  where: vi.fn(),
  writeBatch: () => batch,
  getDocs: () => Promise.resolve({ docs: posts.map((p) => ({ id: p.id, data: () => p })) }),
}));

import { saveEvent } from './save-event';

test('확정 정보가 바뀌면 행사와 함께 해당 글을 재확인 필요로 바꾼다', async () => {
  const prev = makeEvent({ date: { value: '2026-11-21', confirmed: true } });
  const next = makeEvent({ date: { value: '2026-11-28', confirmed: true } });
  const result = await saveEvent(prev, next, { budget: '1', contacts: '', notes: '' });
  expect(result).toEqual({ recheckCount: 1 });
  expect(batch.update).toHaveBeenCalledWith('posts/p1', {
    status: 'needsRecheck',
    updatedAt: expect.any(String),
  });
  expect(batch.update).toHaveBeenCalledTimes(1);
  expect(batch.set).toHaveBeenCalledWith(
    'events/e1',
    expect.objectContaining({ title: next.title }),
  );
  expect(batch.set).toHaveBeenCalledWith('events/e1/private/ops', expect.anything());
  expect(batch.commit).toHaveBeenCalledOnce();
});
