import { expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost } from '@/entities/post';
import { fakeFirestore } from './fake-firestore';
import {
  GenerationConflictError,
  GenerationDispatchError,
  GenerationTargetError,
  markGenerating,
  regenerateStandalonePost,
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

test('일반 글 「처음부터 다시 만들기」는 같은 문서를 메모·지시 그대로 generating으로 되돌리고 dispatch한다', async () => {
  const { id: _id, ...post } = makePost({
    kind: 'notice',
    eventId: null,
    stage: null,
    status: 'failed',
    memo: '메모',
    instruction: '짧게',
  });
  const { db, store } = fakeFirestore({ 'posts/n1': post });
  const fetch = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  expect(await regenerateStandalonePost('n1', { db: db as never, token: 't' })).toEqual({
    postId: 'n1',
  });
  expect(store.get('posts/n1')).toMatchObject({
    status: 'generating',
    memo: '메모',
    instruction: '짧게',
    error: null,
  });
  expect(fetch).toHaveBeenCalledTimes(1);

  // 방금 시작한 작업이 있으면 다시 시작하지 않는다.
  await expect(
    regenerateStandalonePost('n1', { db: db as never, token: 't' }),
  ).rejects.toBeInstanceOf(GenerationConflictError);
  // dispatch가 실패하면 이전 상태로 되돌린다.
  store.set('posts/n1', { ...post, status: 'draft' });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 500 })),
  );
  await expect(
    regenerateStandalonePost('n1', { db: db as never, token: 't' }),
  ).rejects.toBeInstanceOf(GenerationDispatchError);
  expect(store.get('posts/n1')).toMatchObject({ status: 'draft' });
  vi.unstubAllGlobals();
});

test('행사 글이나 없는 글은 일반 글로 다시 만들지 않는다', async () => {
  const { id: _id, ...post } = makePost();
  const { db } = fakeFirestore({ 'posts/e1__recruitOpen': post });
  for (const id of ['e1__recruitOpen', 'nope'])
    await expect(
      regenerateStandalonePost(id, { db: db as never, token: 't' }),
    ).rejects.toBeInstanceOf(GenerationTargetError);
});
