import { beforeEach, expect, test, vi } from 'vitest';
import { makePost } from '@/entities/post';
import { fakeFirestore } from '@/features/generate-post/api/fake-firestore';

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
  serverEnv: () => ({ GITHUB_DISPATCH_TOKEN: 'gh-token' }),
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
  mocks.fs = fakeFirestore({ 'posts/p1': existing });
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
  expect(store().get(`posts/${postId}`)).toMatchObject({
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

test('기존 글은 content를 지우지 않고 generating으로 바꾼다', async () => {
  const res = await req({ eventId: 'e1', stage: 'recruitOpen', postId: 'p1' });
  expect(res.status).toBe(202);
  expect(store().get('posts/p1')).toMatchObject({
    status: 'generating',
    content: existing.content,
  });
});

test('이미 만드는 중이면 409', async () => {
  store().set('posts/p1', { ...existing, status: 'generating' });
  expect((await req({ eventId: 'e1', stage: 'recruitOpen', postId: 'p1' })).status).toBe(409);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

test('다른 행사·단계의 글이면 400', async () => {
  expect((await req({ eventId: 'e1', stage: 'review', postId: 'p1' })).status).toBe(400);
});

test('dispatch 실패하면 이전 상태로 되돌리고 502', async () => {
  mocks.fetch.mockResolvedValue(new Response('no', { status: 404 }));
  const res = await req({ eventId: 'e1', stage: 'recruitOpen', postId: 'p1' });
  expect(res.status).toBe(502);
  expect(store().get('posts/p1')).toMatchObject({
    status: 'draft',
    error: '초안 작업을 시작하지 못했습니다',
    content: existing.content,
  });
});
