import { expect, test } from 'vitest';
import { makeEvent } from '@/entities/event';
import { fakeFirestore } from './fake-firestore';
import { GenerationTargetError, markGenerating } from './request-generation.server';

test('행사가 있으면 글을 generating으로 만든다', async () => {
  const { id: _id, ...event } = makeEvent();
  const { db, store } = fakeFirestore({ 'events/e1': event });
  await markGenerating({ eventId: 'e1', stage: 'recruitOpen' }, db as never);
  expect(store.get('posts/e1__recruitOpen')).toMatchObject({ status: 'generating' });
});

test('조회 뒤 트랜잭션이 끝나기 전에 행사가 지워졌으면 글을 만들지 않는다', async () => {
  const { id: _id, ...event } = makeEvent();
  const { db, store } = fakeFirestore({ 'events/e1': event });
  // 트랜잭션 밖 조회에는 행사가 보이고, 트랜잭션 안에서는 이미 지워진 상태를 흉내 낸다.
  const run = db.runTransaction;
  db.runTransaction = (fn) =>
    run((tx: unknown) =>
      fn({
        ...(tx as object),
        get: async (r: { id: string; get: () => Promise<unknown> }) =>
          r.id === 'e1' ? { exists: false } : r.get(),
      } as never),
    );
  await expect(
    markGenerating({ eventId: 'e1', stage: 'recruitOpen' }, db as never),
  ).rejects.toBeInstanceOf(GenerationTargetError);
  expect(store.has('posts/e1__recruitOpen')).toBe(false);
});
