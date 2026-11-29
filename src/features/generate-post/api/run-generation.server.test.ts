import { expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost, sampleContent } from '@/entities/post';
import {
  BudgetExceededError,
  ClaudeContinuationLimitError,
  ClaudeFormatError,
  ClaudeRefusalError,
} from '@/shared/lib/claude/client.server';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';

const gen = vi.hoisted(() => ({ generatePost: vi.fn() }));
vi.mock('./pipeline.server', () => gen);

import { runGeneration } from './run-generation.server';

const setup = (post = {}) => {
  const { id: _e, ...event } = makeEvent(
    { date: { value: '2026-11-21', confirmed: true } },
    { purpose: '목적' },
  );
  const { id: _p, ...base } = makePost({ status: 'generating', ...post });
  const f = fakeFirestore({
    'posts/p1': base,
    'events/e1': event,
    'styleSamples/s1': { channel: 'threads', text: '샘플' },
    'config/settings': { bannedPhrases: ['혁신적'] },
  });
  return { ...f, run: () => runGeneration('p1', { db: f.db as never, caller: {} as never }) };
};

test('성공하면 draft와 content를 저장한다', async () => {
  const content = { ...sampleContent(), threads: { text: '새 글' } };
  gen.generatePost.mockResolvedValue({ content, issues: ['문제'] });
  const { store, run } = setup();
  await run();
  expect(store.get('posts/p1')).toMatchObject({
    status: 'draft',
    content,
    issues: ['문제'],
    usedFields: ['date'],
    error: null,
    generationStartedAt: null,
  });
  const input = gen.generatePost.mock.calls[0][1];
  expect(store.get('posts/p1')).toMatchObject({
    checkContext: { info: input.info, sources: input.sources, material: input.material },
  });
  expect(input).toMatchObject({
    kind: 'event',
    stageOrTopic: '모집 오픈',
    info: { date: '2026-11-21' },
    bannedPhrases: ['혁신적'],
    styleSamples: [{ id: 's1', channel: 'threads', text: '샘플' }],
  });
});

test('거부되면 기존 content를 두고 failed로 바꾼다', async () => {
  gen.generatePost.mockRejectedValue(new ClaudeRefusalError('원문'));
  const { store, run } = setup();
  await run();
  const saved = store.get('posts/p1');
  expect(saved).toMatchObject({ status: 'failed', content: sampleContent() });
  expect(saved?.error).toEqual(expect.any(String));
  expect(saved?.error).not.toContain('원문');
});

test('한도 초과 사유를 쓴다', async () => {
  gen.generatePost.mockRejectedValue(new BudgetExceededError('x'));
  const { store, run } = setup();
  await run();
  expect(store.get('posts/p1')?.error).toBe('이번 달 Claude 사용 한도에 도달했습니다');
});

test.each([new ClaudeFormatError('x'), new ClaudeContinuationLimitError('x')])(
  '형식·이어쓰기 한도 오류도 failed로 기록한다',
  async (err) => {
    gen.generatePost.mockRejectedValue(err);
    const { store, run } = setup();
    await run();
    expect(store.get('posts/p1')).toMatchObject({ status: 'failed', content: sampleContent() });
  },
);

test('알 수 없는 오류는 failed로 기록하고 다시 던진다', async () => {
  gen.generatePost.mockRejectedValue(new Error('boom'));
  const { store, run } = setup();
  await expect(run()).rejects.toThrow('boom');
  expect(store.get('posts/p1')).toMatchObject({ status: 'failed' });
  expect(store.get('posts/p1')?.error).not.toContain('boom');
});

test('글 문서가 손상돼도 failed로 기록하고 다시 던진다', async () => {
  const { store, run } = setup();
  store.set('posts/p1', { status: 'generating', kind: 'bad' });
  await expect(run()).rejects.toThrow();
  expect(store.get('posts/p1')).toMatchObject({ status: 'failed', generationStartedAt: null });
});

test('생성 중 글이 지워졌으면(NOT_FOUND) 던지지 않고 마친다', async () => {
  gen.generatePost.mockRejectedValue(new Error('알 수 없는 오류'));
  const { db, run } = setup();
  const doc = db.doc;
  db.doc = (path: string) => {
    const r = doc(path);
    return path === 'posts/p1'
      ? { ...r, update: async () => Promise.reject(Object.assign(new Error('x'), { code: 5 })) }
      : r;
  };
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await expect(run()).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledWith(expect.stringContaining('p1'));
  log.mockRestore();
});

test('메모 글은 행사 없이 메모를 재료로 만들고, 검사 재료에 메모를 남긴다', async () => {
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = setup({
    kind: 'teamIntro',
    eventId: null,
    stage: null,
    memo: '김예시: 백엔드 운영진',
    instruction: '밝게',
  });
  store.delete('events/e1');
  await run();
  expect(gen.generatePost.mock.calls[0][1]).toMatchObject({
    kind: 'teamIntro',
    stageOrTopic: '운영진 소개',
    material: '김예시: 백엔드 운영진',
    memo: '김예시: 백엔드 운영진',
    instruction: '밝게',
    info: {},
    sources: [],
  });
  expect(store.get('posts/p1')).toMatchObject({
    status: 'draft',
    checkContext: {
      info: {},
      sources: [],
      material: '김예시: 백엔드 운영진',
      memo: '김예시: 백엔드 운영진',
    },
  });
});

test('기술 소식 글은 소식 작업(runNews)에 넘기고, 고를 소식이 없으면 failed로 둔다', async () => {
  gen.generatePost.mockClear();
  const { store, db } = setup({ kind: 'news', eventId: null, stage: null });
  const runNews = vi.fn(async () => 'skipped-no-topic' as const);
  await runGeneration('p1', { db: db as never, caller: {} as never, runNews });
  expect(runNews).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', kind: 'news' }));
  expect(gen.generatePost).not.toHaveBeenCalled();
  expect(store.get('posts/p1')).toMatchObject({
    status: 'failed',
    error: '소개할 만한 기술 소식을 찾지 못했습니다',
  });
});
