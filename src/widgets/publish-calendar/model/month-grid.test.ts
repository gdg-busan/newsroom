import { expect, test } from 'vitest';
import { makePost } from '@/entities/post';
import { monthGrid, monthQueryRange, shiftMonth } from './month-grid';

test('2026년 12월 표는 11월 30일(월)에서 시작한다', () => {
  expect(monthGrid('2026-12', [])[0][0]).toEqual({
    date: '2026-11-30',
    inMonth: false,
    posts: [],
    events: [],
    meetings: [],
  });
});

test('표는 7칸씩 주 단위이고 마지막 칸은 일요일이다', () => {
  const g = monthGrid('2026-12', []);
  expect(g).toHaveLength(5);
  expect(g.every((w) => w.length === 7)).toBe(true);
  expect(g[4][6].date).toBe('2027-01-03');
});

test('글은 예약일(없으면 만든 날)의 서울 날짜 칸에 놓인다', () => {
  const a = makePost({ id: 'a', scheduledAt: '2026-12-03T15:30:00Z' }); // 서울 12-04 00:30
  const b = makePost({ id: 'b', scheduledAt: null, createdAt: '2026-12-01T09:00:00+09:00' });
  const cells = monthGrid('2026-12', [a, b]).flat();
  expect(cells.find((c) => c.date === '2026-12-04')?.posts).toEqual([a]);
  expect(cells.find((c) => c.date === '2026-12-01')?.posts).toEqual([b]);
});

test('달 이동과 조회 범위', () => {
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  expect(monthQueryRange('2026-12')).toEqual({ from: '2026-11-29', to: '2027-01-05' });
});

test('같은 날 글은 시각 순으로 놓는다', () => {
  const late = makePost({ id: 'late', scheduledAt: '2026-12-03T10:00:00+09:00' });
  const early = makePost({ id: 'early', scheduledAt: '2026-12-03T09:00:00+09:00' });
  const cell = monthGrid('2026-12', [late, early])
    .flat()
    .find((c) => c.date === '2026-12-03');
  expect(cell?.posts.map((p) => p.id)).toEqual(['early', 'late']);
});
