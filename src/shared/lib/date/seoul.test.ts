import { describe, expect, test } from 'vitest';
import {
  seoulDate,
  seoulDateLine,
  seoulDateTimeToIso,
  seoulMonthKey,
  seoulWeekRange,
} from './seoul';

describe('seoul', () => {
  test('서울 기준 주는 월요일에 시작한다', () => {
    // 2026-11-30(월) 01:00 KST = 2026-11-29T16:00Z
    expect(seoulWeekRange(new Date('2026-11-29T16:00:00Z'))).toEqual({
      start: '2026-11-30',
      end: '2026-12-06',
    });
  });

  test('일요일은 직전 월요일의 주에 속한다', () => {
    expect(seoulWeekRange(new Date('2026-12-06T10:00:00Z'))).toEqual({
      start: '2026-11-30',
      end: '2026-12-06',
    });
  });

  test('UTC 자정 직전도 서울 날짜로 바꾼다', () => {
    expect(seoulDate('2026-11-30T15:30:00Z')).toBe('2026-12-01');
  });

  test('월 키는 서울 기준 YYYY-MM이다', () => {
    expect(seoulMonthKey('2026-11-30T15:30:00Z')).toBe('2026-12');
  });

  test('서울 날짜와 시각을 ISO 8601로 바꾼다', () => {
    expect(seoulDateTimeToIso('2026-12-01', '09:30')).toBe('2026-12-01T09:30:00+09:00');
  });
});

test('날짜줄은 서울 기준 `YYYY.MM.DD (요일)`이다', () => {
  expect(seoulDateLine(new Date('2026-11-27T15:30:00Z'))).toBe('2026.11.28 (토)');
});
