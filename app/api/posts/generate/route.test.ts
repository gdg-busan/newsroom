import { beforeEach, expect, test, vi } from 'vitest';
import { makePost } from '@/entities/post';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';

const mocks = vi.hoisted(() => ({ verifyOperator: vi.fn(), fs: null as unknown, fetch: vi.fn() }));
vi.mock('@/features/auth/api/verify-operator.server', () => {
  class OperatorError extends Error {
    constructor(
      readonly status: 401 | 403,
      message: string,
    ) {
      super(message);
    }
  }
  return { OperatorError, verifyOperator: mocks.verifyOperator };
});
vi.mock('@/shared/lib/firebase/admin.server', () => ({
  adminDb: () => (mocks.fs as { db: unknown }).db,
}));
vi.mock('@/shared/config/env.server', () => ({
  serverEnv: () => ({}),
  githubDispatchToken: () => 'gh-token',
  githubApiUrl: () => 'https://api.github.com',
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { POST } from './route';

const req = (body: unknown) =>
  POST(
    new Request('http://x.test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
const store = () => (mocks.fs as ReturnType<typeof fakeFirestore>).store;
const { id: _id, ...existing } = makePost({ status: 'draft' });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  mocks.fs = fakeFirestore({ 'posts/e1__recruitOpen': existing, 'events/e1': { title: 't' } });
  mocks.fetch.mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', mocks.fetch);
});

test('토큰이 없으면 401이고 dispatch하지 않는다', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(401, '로그인이 필요합니다'));
  expect((await req({ eventId: 'e1', stage: 'review' })).status).toBe(401);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

test('잘못된 요청은 400', async () => {
  expect((await req({ eventId: 'e1', stage: 'nope' })).status).toBe(400);
});

test('새 글은 generating으로 만들고 workflow를 dispatch한다', async () => {
  const res = await req({ eventId: 'e1', stage: 'review', operatorMemo: '메모' });
  expect(res.status).toBe(202);
  const { postId } = await res.json();
  expect(postId).toBe('e1__review');
  expect(store().get(`posts/${postId}`)).toMatchObject({
    generationStartedAt: expect.any(String),
    kind: 'event',
    eventId: 'e1',
    stage: 'review',
    status: 'generating',
    content: null,
    operatorMemo: '메모',
  });
  const [url, init] = mocks.fetch.mock.calls[0];
  expect(url).toBe(
    'https://api.github.com/repos/gdg-busan/newsroom/actions/workflows/generate.yml/dispatches',
  );
  expect(init.method).toBe('POST');
  expect(init.headers).toMatchObject({
    Authorization: 'Bearer gh-token',
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  });
  expect(JSON.parse(init.body)).toEqual({ ref: 'main', inputs: { postId } });
});

const ID = 'e1__recruitOpen';
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

test('기존 글은 content를 지우지 않고 generating으로 바꾼다', async () => {
  const res = await req({ eventId: 'e1', stage: 'recruitOpen', postId: ID });
  expect(res.status).toBe(202);
  expect(store().get(`posts/${ID}`)).toMatchObject({
    status: 'generating',
    content: existing.content,
  });
});

test('postId 없이 다시 눌러도 같은 글을 쓴다', async () => {
  const res = await req({ eventId: 'e1', stage: 'recruitOpen' });
  expect(await res.json()).toEqual({ postId: ID });
});

test('방금 시작한 작업이 있으면 409', async () => {
  store().set(`posts/${ID}`, {
    ...existing,
    status: 'generating',
    generationStartedAt: minutesAgo(5),
  });
  expect((await req({ eventId: 'e1', stage: 'recruitOpen' })).status).toBe(409);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

test('35분 넘게 멈춘 작업은 다시 요청할 수 있다', async () => {
  store().set(`posts/${ID}`, {
    ...existing,
    status: 'generating',
    generationStartedAt: minutesAgo(40),
  });
  expect((await req({ eventId: 'e1', stage: 'recruitOpen' })).status).toBe(202);
  expect(mocks.fetch).toHaveBeenCalledOnce();
});

test('다른 행사·단계의 글 ID나 없는 행사는 404', async () => {
  expect((await req({ eventId: 'e1', stage: 'review', postId: ID })).status).toBe(404);
  expect((await req({ eventId: 'nope', stage: 'review' })).status).toBe(404);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

test('dispatch 실패하면 이전 상태로 되돌리고 502', async () => {
  mocks.fetch.mockResolvedValue(new Response('no', { status: 404 }));
  const res = await req({ eventId: 'e1', stage: 'recruitOpen' });
  expect(res.status).toBe(502);
  expect(store().get(`posts/${ID}`)).toMatchObject({
    generationStartedAt: null,
    status: 'draft',
    error: '초안 작업을 시작하지 못했습니다',
    content: existing.content,
  });
});

test('행사 없이 공지를 요청하면 generating 글을 만들고 dispatch를 한 번 부른다', async () => {
  mocks.fs = fakeFirestore({});
  const res = await req({ kind: 'notice', memo: '12월 모임 장소 변경', instruction: '짧게' });
  expect(res.status).toBe(202);
  const { postId } = await res.json();
  expect(store().get(`posts/${postId}`)).toMatchObject({
    kind: 'notice',
    eventId: null,
    status: 'generating',
    memo: '12월 모임 장소 변경',
  });
  expect(mocks.fetch).toHaveBeenCalledOnce();
});

test('메모 글은 메모가 없거나 설정의 메모 한도를 넘으면 400이고 dispatch하지 않는다', async () => {
  mocks.fs = fakeFirestore({ 'config/settings': { limits: { memoMaxChars: 200 } } });
  expect((await req({ kind: 'recruit' })).status).toBe(400);
  expect((await req({ kind: 'recruit', memo: '가'.repeat(201) })).status).toBe(400);
  expect((await req({ kind: 'recruit', memo: '가'.repeat(200) })).status).toBe(202);
  expect(mocks.fetch).toHaveBeenCalledOnce();
});

test('행사 글 운영진 메모도 설정의 메모 한도를 따른다', async () => {
  store().set('config/settings', { limits: { memoMaxChars: 200 } });
  expect(
    (await req({ eventId: 'e1', stage: 'review', operatorMemo: '가'.repeat(201) })).status,
  ).toBe(400);
});

test('일반 글 id만 보내면 그 글을 처음부터 다시 만든다', async () => {
  const { id: _id, ...notice } = makePost({
    kind: 'notice',
    eventId: null,
    stage: null,
    memo: '메모',
  });
  store().set('posts/n1', notice);
  const res = await req({ postId: 'n1' });
  expect(res.status).toBe(202);
  expect(store().get('posts/n1')).toMatchObject({ status: 'generating', memo: '메모' });
  expect((await req({ postId: ID })).status).toBe(404);
});

test('없을 때만 만들기로 요청했는데 글이 있으면 409이고 다시 만들지 않는다', async () => {
  const res = await req({ eventId: 'e1', stage: 'recruitOpen', onlyIfMissing: true });
  expect(res.status).toBe(409);
  expect((await res.json()).error).toBe('이 단계 글이 이미 있습니다');
  expect(store().get(`posts/${ID}`)).toMatchObject({ status: 'draft' });
});

test('새 글에는 넘긴 예약 시각을 채운다', async () => {
  const res = await req({
    eventId: 'e1',
    stage: 'teaser',
    onlyIfMissing: true,
    scheduledAt: '2027-01-09T10:00:00+09:00',
  });
  expect(res.status).toBe(202);
  expect(store().get('posts/e1__teaser')).toMatchObject({
    scheduledAt: '2027-01-09T10:00:00+09:00',
  });
});

test('게시한 글이나 발행 중인 글은 다시 만들지 않는다', async () => {
  store().set(`posts/${ID}`, { ...existing, status: 'posted' });
  const res = await req({ eventId: 'e1', stage: 'recruitOpen', postId: ID });
  expect(res.status).toBe(409);
  expect((await res.json()).error).toBe('게시한 글은 다시 만들 수 없습니다');
  store().set(`posts/${ID}`, {
    ...existing,
    status: 'approved',
    publish: { ...existing.publish, lockedUntil: new Date(Date.now() + 60_000).toISOString() },
  });
  expect((await req({ eventId: 'e1', stage: 'recruitOpen', postId: ID })).status).toBe(409);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

test('게시한 일반 글을 처음부터 다시 만들라고 하면 409와 이유를 돌려준다', async () => {
  const { id: _n, ...notice } = makePost({
    id: 'n1',
    kind: 'notice',
    eventId: null,
    stage: null,
    status: 'posted',
  });
  store().set('posts/n1', notice);
  const res = await req({ postId: 'n1' });
  expect(res.status).toBe(409);
  expect((await res.json()).error).toBe('게시한 글은 다시 만들 수 없습니다');
  expect(store().get('posts/n1')).toMatchObject({ status: 'posted' });
  expect(mocks.fetch).not.toHaveBeenCalled();
});

test('기술 소식은 주제(200자 이하)를 글에 저장하고, 넘거나 다른 종류에 주제를 보내면 400이다', async () => {
  const ok = await req({ kind: 'news', topic: '가'.repeat(200) });
  expect(ok.status).toBe(202);
  const { postId } = await ok.json();
  expect(store().get(`posts/${postId}`)).toMatchObject({ kind: 'news', topic: '가'.repeat(200) });
  expect((await req({ kind: 'news', topic: '가'.repeat(201) })).status).toBe(400);
  // 공백만 보낸 주제는 주제 없음으로 저장한다.
  const blank = await (await req({ kind: 'news', topic: '   ' })).json();
  expect(store().get(`posts/${blank.postId}`)).not.toHaveProperty('topic');
  expect((await req({ kind: 'notice', memo: '메모', topic: '주제' })).status).toBe(400);
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
});
