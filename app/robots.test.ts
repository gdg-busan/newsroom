import { expect, test } from 'vitest';
import robots from './robots';

test('robots는 전체 크롤링을 막는다', () => {
  expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
});
