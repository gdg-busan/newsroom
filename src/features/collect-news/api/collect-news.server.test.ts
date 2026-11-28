import { expect, test } from 'vitest';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import { collectNews, type NewsCandidate } from './collect-news.server';

const cand = (url: string, publishedAt = '2026-11-25'): NewsCandidate => ({
  title: '제목',
  url,
  publishedAt,
  whatChanged: '바뀐 점',
  whyItMatters: '중요한 이유',
  tryThisWeek: '해볼 것',
});
const fakeCaller = (out: unknown) => {
  const calls: Parameters<ClaudeCaller['structured']>[0][] = [];
  const caller = {
    structured: async (o: (typeof calls)[number]) => {
      calls.push(o);
      return o.schema.parse(out);
    },
  } as ClaudeCaller;
  return { caller, calls };
};
const opts = { domains: ['blog.google'], since: '2026-11-23' };

test('후보에 없는 URL을 고르면 버린다', async () => {
  const { caller } = fakeCaller({
    candidates: [cand('https://blog.google/a')],
    pickedUrl: 'https://blog.google/zzz',
  });
  expect((await collectNews(caller, opts)).picked).toBeNull();
});
test('허용 도메인 밖 URL을 고르면 버린다', async () => {
  const url = 'https://evil.example/a';
  const { caller } = fakeCaller({ candidates: [cand(url)], pickedUrl: url });
  expect((await collectNews(caller, opts)).picked).toBeNull();
});
test.each([
  'https://notblog.google/a',
  'https://blog.google.attacker.io/a',
  'https://blog.google@evil.com/a',
])('도메인을 흉내 낸 URL %s은 버린다', async (url) => {
  const { caller } = fakeCaller({ candidates: [cand(url)], pickedUrl: url });
  expect((await collectNews(caller, opts)).picked).toBeNull();
});
test('날짜 형식이 아니면 응답 형식 오류다', async () => {
  const url = 'https://blog.google/a';
  const { caller } = fakeCaller({ candidates: [cand(url, 'Nov 25, 2026')], pickedUrl: url });
  await expect(collectNews(caller, opts)).rejects.toThrow();
});
test('내일보다 뒤인 발행일은 버린다', async () => {
  const url = 'https://blog.google/a';
  const future = new Date(Date.now() + 3 * 86400_000).toISOString().slice(0, 10);
  const { caller } = fakeCaller({ candidates: [cand(url, future)], pickedUrl: url });
  expect((await collectNews(caller, opts)).picked).toBeNull();
});
test('발행일이 기준일보다 앞서면 버린다', async () => {
  const url = 'https://blog.google/a';
  const { caller } = fakeCaller({ candidates: [cand(url, '2026-11-01')], pickedUrl: url });
  expect((await collectNews(caller, opts)).picked).toBeNull();
});
test('하위 도메인과 정상 후보는 고른다. 도구에 도메인을 넘긴다', async () => {
  const url = 'https://cloud.blog.google/a';
  const { caller, calls } = fakeCaller({ candidates: [cand(url)], pickedUrl: url });
  const r = await collectNews(caller, opts);
  expect(r.picked?.url).toBe(url);
  expect(calls[0].kind).toBe('news');
  expect(calls[0].tools).toEqual([
    {
      type: 'web_search_20260209',
      name: 'web_search',
      allowed_domains: ['blog.google'],
      max_uses: 8,
    },
    {
      type: 'web_fetch_20260209',
      name: 'web_fetch',
      allowed_domains: ['blog.google'],
      max_uses: 6,
    },
  ]);
});
test('고른 글이 없으면 null이다', async () => {
  const { caller } = fakeCaller({ candidates: [], pickedUrl: null });
  expect(await collectNews(caller, opts)).toEqual({ picked: null, candidates: [] });
});
