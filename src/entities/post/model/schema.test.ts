import { expect, test } from 'vitest';
import { makePost, postContentSchema, postSchema, sampleContent } from '..';

const withSlides = (n: number) => {
  const c = sampleContent();
  c.instagram.slides = Array.from({ length: n }, (_, i) => ({
    title: `t${i}`,
    body: 'b',
    alt: 'a',
  }));
  return c;
};

test('슬라이드는 3~5장만 허용한다', () => {
  expect(postContentSchema.safeParse(withSlides(2)).success).toBe(false);
  expect(postContentSchema.safeParse(withSlides(3)).success).toBe(true);
  expect(postContentSchema.safeParse(withSlides(5)).success).toBe(true);
  expect(postContentSchema.safeParse(withSlides(6)).success).toBe(false);
});

test('alt가 빈 문자열이면 거부한다', () => {
  const c = sampleContent();
  c.instagram.slides[0].alt = '';
  expect(postContentSchema.safeParse(c).success).toBe(false);
});

test('makePost 기본값이 스키마를 통과한다', () => {
  expect(postSchema.safeParse(makePost()).success).toBe(true);
});
