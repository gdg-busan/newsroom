import { expect, test } from 'vitest';
import { makePost, POST_STATUSES } from '@/entities/post';
import { groupPosts, postTab } from './tabs';

test('모든 상태가 탭 하나에 들어가고, 초안은 검사 문제가 있으면 「초안」, 없으면 「승인 대기」다', () => {
  for (const status of POST_STATUSES) expect(postTab({ status, issues: [] })).toBeTruthy();
  expect(postTab({ status: 'draft', issues: [] })).toBe('waiting');
  expect(postTab({ status: 'draft', issues: ['문제'] })).toBe('draft');
  expect(postTab({ status: 'failed', issues: [] })).toBe('draft');
  expect(postTab({ status: 'approved', issues: [] })).toBe('scheduled');
});

test('종류·행사 필터를 거쳐 탭별로 나누고 늦은 글부터 둔다', () => {
  const posts = [
    makePost({ id: 'a', createdAt: '2026-11-01T00:00:00+09:00' }),
    makePost({ id: 'b', createdAt: '2026-11-03T00:00:00+09:00' }),
    makePost({ id: 'c', eventId: 'e2', status: 'posted' }),
    makePost({ id: 'n', kind: 'notice', eventId: null, stage: null, status: 'generating' }),
  ];
  const all = groupPosts(posts, { kind: 'all', eventId: 'all' });
  expect(all.waiting.map((p) => p.id)).toEqual(['b', 'a']);
  expect(all.posted.map((p) => p.id)).toEqual(['c']);
  expect(all.generating.map((p) => p.id)).toEqual(['n']);
  const notices = groupPosts(posts, { kind: 'notice', eventId: 'all' });
  expect(
    Object.values(notices)
      .flat()
      .map((p) => p.id),
  ).toEqual(['n']);
  const e2 = groupPosts(posts, { kind: 'all', eventId: 'e2' });
  expect(
    Object.values(e2)
      .flat()
      .map((p) => p.id),
  ).toEqual(['c']);
});
