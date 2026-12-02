import { expect, test, vi } from 'vitest';
import { makePost, type Post, sampleContent } from '@/entities/post';
import type { NewsCandidate } from './collect-news.server';

const news = vi.hoisted(() => ({ collectNews: vi.fn() }));
vi.mock('./collect-news.server', async (orig) => ({ ...(await orig<object>()), ...news }));

import { type GenerateNewsInput, runWeeklyNews } from './run-weekly-news.server';

const cand = (url: string): NewsCandidate => ({
  title: '제목',
  url,
  publishedAt: '2026-11-25',
  whatChanged: '바뀐 점',
  whyItMatters: '중요한 이유',
  tryThisWeek: '해볼 것',
});
const MON = new Date('2026-11-30T00:00:00Z');

function fakeDeps(o: {
  layoutFixes?: number[];
  spentUsd?: number;
  capUsd?: number;
  picked?: NewsCandidate;
  posts?: Post[];
  domains?: string[];
}) {
  const saved: Omit<Post, 'id'>[] = [];
  news.collectNews.mockReset().mockResolvedValue({ picked: o.picked ?? null, candidates: [] });
  const generatePost = vi.fn(async (_c: unknown, _i: GenerateNewsInput) => ({
    content: sampleContent(),
    issues: ['문제'],
    ...(o.layoutFixes && { layoutFixes: o.layoutFixes }),
  }));
  const deps = {
    caller: {} as never,
    generatePost,
    loadPosts: async () => o.posts ?? [],
    loadContext: async () => ({
      styleSamples: [],
      bannedPhrases: ['혁신적'],
      newsDomains: o.domains ?? ['blog.google'],
    }),
    getSpentAndCap: async () => ({ spentUsd: o.spentUsd ?? 0, capUsd: o.capUsd ?? 100 }),
    savePost: async (p: Omit<Post, 'id'>) => {
      saved.push(p);
      return 'news1';
    },
  };
  return { deps, saved, generatePost };
}

test('행사 글이 잡힌 주는 건너뛴다', async () => {
  const { deps } = fakeDeps({ posts: [makePost({ scheduledAt: '2026-12-02T03:00:00Z' })] });
  expect(await runWeeklyNews(deps, MON)).toBe('skipped-event-week');
  expect(news.collectNews).not.toHaveBeenCalled();
});
test.each([
  ['초안', 'draft', '2026-11-24T09:00:00+09:00'],
  ['반려된 글', 'rejected', '2026-11-25T18:00:00+09:00'],
] as const)(
  '최근 6일 안에 만든 소식 글(%s)이 있으면 건너뛴다',
  async (_name, status, createdAt) => {
    const { deps } = fakeDeps({
      posts: [makePost({ kind: 'news', eventId: null, stage: null, status, createdAt })],
    });
    expect(await runWeeklyNews(deps, MON)).toBe('skipped-already-created');
    expect(news.collectNews).not.toHaveBeenCalled();
  },
);
test('최근 6일 안의 실패한 소식 글은 세지 않는다', async () => {
  const { deps } = fakeDeps({
    posts: [
      makePost({
        kind: 'news',
        eventId: null,
        stage: null,
        status: 'failed',
        createdAt: '2026-11-25T18:00:00+09:00',
      }),
    ],
  });
  expect(await runWeeklyNews(deps, MON)).toBe('skipped-no-topic');
});
test('7일 전(지난 월요일)에 만든 소식 글은 세지 않는다', async () => {
  const { deps } = fakeDeps({
    posts: [
      makePost({
        kind: 'news',
        eventId: null,
        stage: null,
        createdAt: '2026-11-23T09:00:00+09:00',
        scheduledAt: '2026-12-03T03:00:00.000Z',
      }),
    ],
  });
  expect(await runWeeklyNews(deps, MON)).toBe('skipped-no-topic');
});
test('「새 글」 요청(onDemand)은 주간 건너뛰기 규칙 없이 한 번 돌고, 예약 시각을 정하지 않는다', async () => {
  const { deps, saved } = fakeDeps({
    picked: cand('https://blog.google/a'),
    posts: [makePost({ scheduledAt: '2026-12-02T03:00:00Z' })],
  });
  const loadPosts = vi.spyOn(deps, 'loadPosts');
  expect(await runWeeklyNews(deps, MON, { onDemand: true })).toBe('created');
  expect(loadPosts).not.toHaveBeenCalled();
  expect(saved).toHaveLength(1);
  expect(saved[0]).toMatchObject({ kind: 'news', status: 'draft', scheduledAt: null });
});
test('한도 80%를 넘으면 소식 글을 만들지 않는다', async () => {
  const { deps } = fakeDeps({ spentUsd: 81, capUsd: 100 });
  expect(await runWeeklyNews(deps, MON)).toBe('skipped-budget');
  expect(news.collectNews).not.toHaveBeenCalled();
});
test('쓸 수 없는 틀을 본문으로 바꾼 카드는 저장한 글 id와 함께 로그로 남긴다', async () => {
  const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
  const { deps } = fakeDeps({ picked: cand('https://blog.google/a'), layoutFixes: [1] });
  expect(await runWeeklyNews(deps, MON)).toBe('created');
  expect(info).toHaveBeenCalledWith('카드 틀을 본문으로 바꿨습니다: news1 카드 2');
  info.mockRestore();
});
test('고른 글이 없으면 건너뛴다', async () => {
  const { deps, saved } = fakeDeps({});
  expect(await runWeeklyNews(deps, MON)).toBe('skipped-no-topic');
  expect(saved).toEqual([]);
});
test('만든 소식 글은 그 주 목요일 정오(서울)에 잡힌다', async () => {
  const { deps, saved, generatePost } = fakeDeps({ picked: cand('https://blog.google/a') });
  expect(await runWeeklyNews(deps, MON)).toBe('created');
  expect(saved[0]).toMatchObject({
    kind: 'news',
    eventId: null,
    stage: null,
    status: 'draft',
    sources: ['https://blog.google/a'],
    scheduledAt: '2026-12-03T03:00:00.000Z',
    issues: ['문제'],
    checkContext: {
      info: {},
      sources: ['https://blog.google/a'],
      material: generatePost.mock.calls[0][1].material,
    },
  });
  expect(generatePost.mock.calls[0][1]).toMatchObject({
    kind: 'news',
    stageOrTopic: '제목',
    operatorMemo: '',
    info: {},
    bannedPhrases: ['혁신적'],
  });
  expect(generatePost.mock.calls[0][1].material).toContain('바뀐 점');
});
test('컨텍스트의 도메인을 쓰고, 기준일은 지난주 월요일이다', async () => {
  const { deps } = fakeDeps({});
  await runWeeklyNews(deps, MON);
  const [, opts] = news.collectNews.mock.calls[0] as [
    unknown,
    { domains: string[]; since: string },
  ];
  expect(opts.domains).toContain('blog.google');
  expect(opts.since).toBe('2026-11-23');
});
test('「새 글」의 주제를 소식 고르기에 넘긴다', async () => {
  const { deps } = fakeDeps({});
  await runWeeklyNews(deps, MON, { onDemand: true, topic: '피클앱 내 미니앱 만들기' });
  expect(news.collectNews.mock.calls[0][1]).toMatchObject({ topic: '피클앱 내 미니앱 만들기' });
});
test('주제가 있으면 글쓰기에 주제와 원문 제목을 함께 넘긴다', async () => {
  const { deps, generatePost } = fakeDeps({ picked: cand('https://pickle.example/a') });
  await runWeeklyNews(deps, MON, { onDemand: true, topic: '피클앱 내 미니앱 만들기' });
  expect(generatePost.mock.calls[0][1].stageOrTopic).toBe(
    '주제: 피클앱 내 미니앱 만들기\n원문 제목: 제목',
  );
});
