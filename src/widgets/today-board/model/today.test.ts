import { expect, test } from 'vitest';
import { addSeoulDays, failedRecently, isUsageNearCap, todayRanges } from './today';

const now = new Date('2026-11-28T10:00:00+09:00'); // 토요일

test('오늘 화면의 기간은 서울 날짜로 계산한다', () => {
  expect(todayRanges(now)).toEqual({
    today: '2026-11-28',
    week: { from: '2026-11-23', to: '2026-11-30' },
    events: { from: '2026-11-28', to: '2026-12-29' },
    meetings: { from: '2026-11-28', to: '2026-12-06' },
  });
  expect(addSeoulDays('2026-12-31', 1)).toBe('2027-01-01');
});

test('월 한도의 80%부터 경고한다', () => {
  expect(isUsageNearCap(79.99, 100)).toBe(false);
  expect(isUsageNearCap(80, 100)).toBe(true);
  expect(isUsageNearCap(1, 0)).toBe(false);
});

test('생성 실패는 최근 7일만 알린다', () => {
  const failed = { status: 'failed', createdAt: '2026-01-01T00:00:00+09:00' };
  expect(failedRecently({ ...failed, updatedAt: '2026-11-22T11:00:00+09:00' }, now)).toBe(true);
  expect(failedRecently({ ...failed, updatedAt: '2026-11-20T09:00:00+09:00' }, now)).toBe(false);
  expect(failedRecently({ ...failed, updatedAt: null }, now)).toBe(false);
  expect(failedRecently({ ...failed, status: 'draft', updatedAt: now.toISOString() }, now)).toBe(
    false,
  );
});
