import { expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { fakeFirestore } from './fake-firestore';
import {
  GenerationDispatchError,
  GenerationTargetError,
  markGenerating,
  requestStandalonePost,
} from './request-generation.server';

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

test('일반 글은 행사 없이 새 id로 generating 글을 만들고 dispatch를 한 번 부른다', async () => {
  const { db, store } = fakeFirestore({});
  const fetch = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  const { postId } = await requestStandalonePost(
    { kind: 'notice', memo: '메모', instruction: '짧게', desiredAt: '2026-12-01T10:00:00+09:00' },
    { db: db as never, token: 't' },
  );
  expect(store.get(`posts/${postId}`)).toMatchObject({
    kind: 'notice',
    eventId: null,
    stage: null,
    status: 'generating',
    memo: '메모',
    instruction: '짧게',
    desiredAt: '2026-12-01T10:00:00+09:00',
    content: null,
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(
    JSON.parse((fetch.mock.calls[0] as unknown as [string, RequestInit])[1].body as string),
  ).toEqual({
    ref: 'main',
    inputs: { postId },
  });
  vi.unstubAllGlobals();
});

test('일반 글 dispatch가 실패하면 글을 failed로 둔다', async () => {
  const { db, store } = fakeFirestore({});
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 500 })),
  );
  await expect(
    requestStandalonePost({ kind: 'news' }, { db: db as never, token: 't' }),
  ).rejects.toBeInstanceOf(GenerationDispatchError);
  expect([...store.values()][0]).toMatchObject({ kind: 'news', status: 'failed' });
  vi.unstubAllGlobals();
});
