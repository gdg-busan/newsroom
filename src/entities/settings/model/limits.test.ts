import { expect, test } from 'vitest';
import { DEFAULT_LIMITS, effectiveLimits, LIMIT_BOUNDS } from './limits';

test('기본값은 범위 안에 있다', () => {
  for (const k of Object.keys(DEFAULT_LIMITS) as (keyof typeof DEFAULT_LIMITS)[]) {
    expect(DEFAULT_LIMITS[k]).toBeGreaterThanOrEqual(LIMIT_BOUNDS[k][0]);
    expect(DEFAULT_LIMITS[k]).toBeLessThanOrEqual(LIMIT_BOUNDS[k][1]);
  }
});

test('설정이 없으면 기본값이다', () => {
  expect(effectiveLimits(undefined)).toEqual(DEFAULT_LIMITS);
  expect(effectiveLimits({})).toEqual(DEFAULT_LIMITS);
});

test('저장된 값은 쓰고 범위 밖이거나 숫자가 아니면 그 항목만 기본값이다', () => {
  const got = effectiveLimits({
    limits: {
      styleSampleMaxChars: 1000,
      memoMaxChars: 5,
      styleSamplesPerChannel: 'x',
      newsDomainsMax: 2.5,
    },
  });
  expect(got.styleSampleMaxChars).toBe(1000);
  expect(got.memoMaxChars).toBe(DEFAULT_LIMITS.memoMaxChars);
  expect(got.styleSamplesPerChannel).toBe(DEFAULT_LIMITS.styleSamplesPerChannel);
  expect(got.newsDomainsMax).toBe(DEFAULT_LIMITS.newsDomainsMax);
});
