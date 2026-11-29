import { expect, test } from 'vitest';
import { DEFAULT_AUTO_SCHEDULE, effectiveAutoSchedule } from './auto-schedule';

test('설정이 없으면 명세 §5 기본값이다', () => {
  expect(effectiveAutoSchedule(undefined)).toEqual(DEFAULT_AUTO_SCHEDULE);
  expect(DEFAULT_AUTO_SCHEDULE.teaser).toEqual({ enabled: true, offsetDays: -21 });
  expect(DEFAULT_AUTO_SCHEDULE.speakerCall.enabled).toBe(false);
  expect(DEFAULT_AUTO_SCHEDULE.countdown.days).toEqual([7, 3]);
  expect(DEFAULT_AUTO_SCHEDULE.publishTime).toBe('10:00');
});

test('저장된 항목은 쓰고 깨진 항목만 기본값으로 돌아간다', () => {
  const got = effectiveAutoSchedule({
    autoSchedule: {
      teaser: { enabled: false, offsetDays: -10 },
      review: { offsetDays: 'x' },
      publishTime: '25:99',
    },
  });
  expect(got.teaser).toEqual({ enabled: false, offsetDays: -10 });
  expect(got.review).toEqual(DEFAULT_AUTO_SCHEDULE.review);
  expect(got.publishTime).toBe('10:00');
});
