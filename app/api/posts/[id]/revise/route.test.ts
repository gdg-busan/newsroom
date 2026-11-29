import { beforeEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost, sampleContent } from '@/entities/post';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';

const mocks = vi.hoisted(() => ({
  verifyOperator: vi.fn(),
  structured: vi.fn(),
  fs: null as unknown,
}));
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
vi.mock('@/shared/config/env.server', () => ({ serverEnv: () => ({}) }));
vi.mock('@/shared/lib/claude/usage-repo.server', () => ({
  defaultClaudeCaller: () => ({ structured: mocks.structured }),
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { BudgetExceededError, ClaudeRefusalError } from '@/shared/lib/claude/client.server';
import { POST } from './route';

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const call = (body: unknown, id = 'p1') =>
  POST(
    new Request('http://x.test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    ctx(id),
  );
const ok = { scope: { kind: 'threads' }, instruction: '더 짧게' };
const store = () => (mocks.fs as ReturnType<typeof fakeFirestore>).store;
const { id: _id, ...base } = makePost({
  status: 'approved',
  updatedAt: 't1',
  publishMode: 'manual',
  eventId: 'e1',
});
const { id: _eid, ...event } = makeEvent({ date: { value: '2026-11-21', confirmed: true } });
const revised = () => {
  const c = sampleContent();
  c.threads.text = '짧은 글';
  return c;
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  mocks.structured.mockResolvedValue(revised());
  mocks.fs = fakeFirestore({ 'posts/p1': base, 'events/e1': event });
});

test('토큰이 없으면 401이고 Claude를 부르지 않는다', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(401, '로그인이 필요합니다'));
  expect((await call(ok)).status).toBe(401);
  expect(mocks.structured).not.toHaveBeenCalled();
});

test('지시가 비어 있거나 500자를 넘으면 400이다', async () => {
  expect((await call({ ...ok, instruction: '   ' })).status).toBe(400);
  expect((await call({ ...ok, instruction: 'a'.repeat(501) })).status).toBe(400);
  expect((await call({ ...ok, scope: { kind: 'nope' } })).status).toBe(400);
  expect(mocks.structured).not.toHaveBeenCalled();
});

test('다시 쓰기 지시 한도는 설정을 따른다', async () => {
  store().set('config/settings', { limits: { reviseInstructionMaxChars: 100 } });
  expect((await call({ ...ok, instruction: 'a'.repeat(101) })).status).toBe(400);
  expect((await call({ ...ok, instruction: 'a'.repeat(100) })).status).toBe(200);
});

test('글에 없는 카드 번호는 400이다', async () => {
  expect((await call({ ...ok, scope: { kind: 'slide', index: 3 } })).status).toBe(400);
});

test('없는 글은 404, 만드는 중이거나 게시한 글은 409다', async () => {
  expect((await call(ok, 'nope')).status).toBe(404);
  for (const status of ['generating', 'posted']) {
    store().set('posts/p1', { ...base, status });
    expect((await call(ok)).status).toBe(409);
  }
});

test('범위만 고쳐 저장하고 승인된 글은 초안으로 돌린다', async () => {
  const res = await call({ scope: { kind: 'threads' }, instruction: ' 더 짧게 ' });
  expect(res.status).toBe(200);
  const { post } = await res.json();
  expect(post).toMatchObject({ id: 'p1', status: 'draft', publishMode: null });
  expect(post.content.threads.text).toBe('짧은 글');
  expect(post.previousContent).toEqual(sampleContent());
  expect(post.revisionLog).toEqual([
    { at: expect.any(String), by: 'a@gdg.dev', scope: { kind: 'threads' }, instruction: '더 짧게' },
  ]);
  expect(store().get('posts/p1')).toMatchObject({ status: 'draft', content: post.content });
  expect(post.updatedAt).not.toBe('t1');
  expect(mocks.structured.mock.calls[0][0]).toMatchObject({ kind: 'revise', effort: 'high' });
});

test('행사 글은 지금 행사 정보로 재료와 검사 재료를 새로 만든다', async () => {
  const res = await call(ok);
  const { post } = await res.json();
  expect(post.checkContext.info).toEqual({ date: '2026-11-21' });
});

test('행사 글의 검사 재료를 새로 만들어도 만들 때 정한 이모지 한도는 그대로 둔다', async () => {
  store().set('posts/p1', {
    ...base,
    checkContext: { info: {}, sources: [], material: '', maxEmoji: 1 },
  });
  const { post } = await (await call(ok)).json();
  expect(post.checkContext.maxEmoji).toBe(1);
  // 예전 글(한도 없음)은 기본값 3이다.
  store().set('posts/p1', { ...base, checkContext: { info: {}, sources: [], material: '' } });
  expect((await (await call(ok)).json()).post.checkContext.maxEmoji).toBe(3);
});

test('후기 글은 앨범 링크를 검사 재료의 허용 링크로 둔다', async () => {
  store().set('posts/p1', { ...base, stage: 'review' });
  store().set('events/e1', {
    ...event,
    review: { albumUrl: 'https://photos.example.com/a', sheetUrl: '' },
  });
  const { post } = await (await call(ok)).json();
  expect(post.checkContext.allowedUrls).toEqual(['https://photos.example.com/a']);
});

test('카운트다운 글은 D-값을 재료에 넣는다', async () => {
  store().set('posts/p1', { ...base, stage: 'countdown', countdownDay: 7 });
  const { post } = await (await call(ok)).json();
  expect(post.checkContext.material).toContain('D-7');
});

test('Claude가 일하는 사이 글이 바뀌면 409이고 덮어쓰지 않는다', async () => {
  mocks.structured.mockImplementation(async () => {
    store().set('posts/p1', { ...base, updatedAt: 't2', operatorMemo: '다른 사람이 고침' });
    return revised();
  });
  const res = await call(ok);
  expect(res.status).toBe(409);
  expect((await res.json()).error).toBe(
    '다른 사람이 글을 고쳤습니다. 새로고침 후 다시 시도해 주세요',
  );
  expect(store().get('posts/p1')).toMatchObject({ updatedAt: 't2', content: base.content });
});

test('월 한도는 429, 거부는 502이고 내용을 되돌려주지 않는다', async () => {
  mocks.structured.mockRejectedValueOnce(new BudgetExceededError('월 한도를 넘었습니다 ($100)'));
  const budget = await call(ok);
  expect(budget.status).toBe(429);
  expect((await budget.json()).error).toBe('이번 달 Claude 사용 한도에 도달했습니다');
  mocks.structured.mockRejectedValueOnce(new ClaudeRefusalError('거부 본문 더듬이'));
  const refused = await call(ok);
  expect(refused.status).toBe(502);
  expect(JSON.stringify(await refused.json())).not.toContain('더듬이');
});
