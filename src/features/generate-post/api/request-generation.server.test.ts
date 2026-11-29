import { expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost, type Post } from '@/entities/post';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';
import {
  GenerationBlockedError,
  GenerationConflictError,
  GenerationDispatchError,
  GenerationExistsError,
  GenerationTargetError,
  markGenerating,
  regenerateStandalonePost,
  requestIfMissing,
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

test('카운트다운은 D-값마다 따로 글을 만들고 예약 시각을 채운다', async () => {
  const { id: _id, ...event } = makeEvent();
  const { db, store } = fakeFirestore({ 'events/e1': event });
  await markGenerating(
    { eventId: 'e1', stage: 'countdown', day: 7, scheduledAt: '2027-01-23T10:00:00+09:00' },
    db as never,
  );
  expect(store.get('posts/e1__countdown_d7')).toMatchObject({
    stage: 'countdown',
    countdownDay: 7,
    status: 'generating',
    scheduledAt: '2027-01-23T10:00:00+09:00',
  });
});

test('없을 때만 만들기는 이미 있는 글(초안)을 다시 만들지 않는다', async () => {
  const { id: _id, ...event } = makeEvent();
  const { id: _pid, ...post } = makePost({ id: 'e1__teaser', stage: 'teaser' });
  const { db, store } = fakeFirestore({ 'events/e1': event, 'posts/e1__teaser': post });
  await expect(
    markGenerating({ eventId: 'e1', stage: 'teaser', onlyIfMissing: true }, db as never),
  ).rejects.toBeInstanceOf(GenerationConflictError);
  expect(store.get('posts/e1__teaser')).toMatchObject({ status: 'draft' });
});

test('매일 작업과 「지금 만들기」가 같은 단계를 동시에 요청해도 글은 하나만 시작한다', async () => {
  const { id: _id, ...event } = makeEvent();
  const { db, store } = fakeFirestore({ 'events/e1': event });
  const results = await Promise.allSettled([
    markGenerating({ eventId: 'e1', stage: 'countdown', day: 3, onlyIfMissing: true }, db as never),
    markGenerating({ eventId: 'e1', stage: 'countdown', day: 3 }, db as never),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(results.find((r) => r.status === 'rejected')).toMatchObject({
    reason: expect.any(GenerationConflictError),
  });
  expect([...store.keys()].filter((k) => k.startsWith('posts/'))).toEqual([
    'posts/e1__countdown_d3',
  ]);
});

test('카운트다운에 D-값이 없거나 다른 단계에 D-값이 있으면 만들지 않는다', async () => {
  const { id: _id, ...event } = makeEvent();
  const { db, store } = fakeFirestore({ 'events/e1': event });
  await expect(
    markGenerating({ eventId: 'e1', stage: 'countdown' }, db as never),
  ).rejects.toBeInstanceOf(GenerationTargetError);
  await expect(
    markGenerating({ eventId: 'e1', stage: 'teaser', day: 3 }, db as never),
  ).rejects.toBeInstanceOf(GenerationTargetError);
  expect([...store.keys()]).toEqual(['events/e1']);
});

test('자동 요청(80% 규칙·매일 일정)은 글이 있으면 dispatch 없이 exists를 돌려준다', async () => {
  const { id: _id, ...event } = makeEvent();
  const { id: _pid, ...post } = makePost({ id: 'e1__deadlineReminder', stage: 'deadlineReminder' });
  const { db } = fakeFirestore({ 'events/e1': event, 'posts/e1__deadlineReminder': post });
  const fetch = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetch);
  await expect(
    markGenerating({ eventId: 'e1', stage: 'deadlineReminder', onlyIfMissing: true }, db as never),
  ).rejects.toBeInstanceOf(GenerationExistsError);
  expect(
    await requestIfMissing(
      { eventId: 'e1', stage: 'deadlineReminder' },
      { db: db as never, token: 't' },
    ),
  ).toBe('exists');
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

test('게시했거나 채널에 닿은 글은 다시 만들지 않는다', async () => {
  const { id: _id, ...event } = makeEvent();
  const { id: _pid, ...post } = makePost({
    id: 'e1__teaser',
    stage: 'teaser',
    status: 'failed',
    publish: {
      instagram: { state: 'failed', containerId: 'c1' } as never,
      threads: null,
      lockedUntil: null,
      lockedBy: null,
    },
  });
  const { db, store } = fakeFirestore({ 'events/e1': event, 'posts/e1__teaser': post });
  await expect(
    markGenerating({ eventId: 'e1', stage: 'teaser', postId: 'e1__teaser' }, db as never),
  ).rejects.toBeInstanceOf(GenerationBlockedError);
  expect(store.get('posts/e1__teaser')).toMatchObject({ status: 'failed' });
});

test('게시했거나 채널로 보내기 시작했거나 발행 중인 일반 글은 처음부터 다시 만들지 않는다', async () => {
  const cases: [{ status: Post['status'] } & Partial<Post>, string][] = [
    [{ status: 'posted' }, '게시한 글은 다시 만들 수 없습니다'],
    [
      {
        status: 'approved',
        publish: {
          instagram: null,
          threads: { state: 'pending' } as never,
          lockedUntil: null,
          lockedBy: null,
        },
      },
      '이미 인스타그램·스레드로 보내기 시작한 글은 다시 만들 수 없습니다',
    ],
    [
      {
        status: 'approved',
        publish: {
          instagram: null,
          threads: null,
          lockedUntil: new Date(Date.now() + 60_000).toISOString(),
          lockedBy: 'run1',
        },
      },
      '발행 중인 글이라 다시 만들 수 없습니다',
    ],
  ];
  for (const [overrides, message] of cases) {
    const { id: _id, ...post } = makePost({
      id: 'n1',
      kind: 'notice',
      eventId: null,
      stage: null,
      memo: '메모',
      ...overrides,
    });
    const { db, store } = fakeFirestore({ 'posts/n1': post });
    const err = await regenerateStandalonePost('n1', { db: db as never, token: 't' }).catch(
      (e) => e,
    );
    expect(err).toBeInstanceOf(GenerationBlockedError);
    expect(err.message).toBe(message);
    expect(store.get('posts/n1')).toMatchObject({ status: overrides.status });
  }
});
