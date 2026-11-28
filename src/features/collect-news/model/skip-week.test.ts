import { expect, test } from 'vitest';
import { makePost } from '@/entities/post';
import { shouldSkipNewsWeek } from './skip-week';

const week = { start: '2026-11-30', end: '2026-12-06' };

test('행사 글이 잡힌 주는 건너뛴다', () => {
  const posts = [
    makePost({ kind: 'event', status: 'approved', scheduledAt: '2026-12-02T03:00:00Z' }),
  ];
  expect(shouldSkipNewsWeek(posts, week)).toBe(true);
});
test('반려된 행사 글은 건너뛰기 이유가 아니다', () => {
  const posts = [
    makePost({ kind: 'event', status: 'rejected', scheduledAt: '2026-12-02T03:00:00Z' }),
  ];
  expect(shouldSkipNewsWeek(posts, week)).toBe(false);
});
test('다른 주 행사 글이나 일정 없는 글은 무시한다', () => {
  const posts = [
    makePost({ scheduledAt: '2026-12-07T00:00:00Z' }),
    makePost({ scheduledAt: null }),
    makePost({ kind: 'news', eventId: null, scheduledAt: '2026-12-02T03:00:00Z' }),
  ];
  expect(shouldSkipNewsWeek(posts, week)).toBe(false);
});
test('서울 기준 일요일 밤 글은 그 주에 속한다', () => {
  const posts = [makePost({ scheduledAt: '2026-12-06T14:00:00Z' })]; // 12-06 23:00 서울
  expect(shouldSkipNewsWeek(posts, week)).toBe(true);
});
