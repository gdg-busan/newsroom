import { expect, test } from 'vitest';
import type { ScheduleRow } from '@/entities/event';
import { nextPost } from './next-post';

const row = (over: Partial<ScheduleRow>): ScheduleRow => ({
  stage: 'teaser',
  postId: 'p',
  dueDate: '2026-12-05',
  enabled: true,
  custom: false,
  state: 'planned',
  ...over,
});

test('지난 줄·꺼진 줄·글이 있는 줄은 빼고 예정일이 가장 이른 줄을 고른다', () => {
  const rows = [
    row({ postId: 'past', dueDate: '2026-11-20', state: 'past' }),
    row({ postId: 'old', dueDate: '2026-11-28', state: 'needsConfirm' }),
    row({ postId: 'off', dueDate: '2026-12-01', enabled: false }),
    row({ postId: 'exists', dueDate: '2026-12-02', state: 'exists' }),
    row({ postId: 'none', dueDate: null, state: 'needsConfirm' }),
    row({ postId: 'late', dueDate: '2026-12-10', state: 'due' }),
    row({ postId: 'next', dueDate: '2026-12-05', state: 'needsConfirm' }),
  ];
  expect(nextPost(rows, '2026-11-29')?.postId).toBe('next');
});

test('오늘이 예정일인 줄도 고른다', () => {
  expect(nextPost([row({ dueDate: '2026-11-29', state: 'due' })], '2026-11-29')?.dueDate).toBe(
    '2026-11-29',
  );
});

test('고를 줄이 없으면 null', () => {
  expect(nextPost([row({ state: 'exists' }), row({ enabled: false })], '2026-11-29')).toBeNull();
  expect(nextPost([], '2026-11-29')).toBeNull();
});
