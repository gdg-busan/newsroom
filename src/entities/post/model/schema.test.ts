import { expect, test } from 'vitest';
import { isStaleGeneration, makePost, postContentSchema, postSchema, sampleContent } from '..';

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

test('generating이 35분을 넘기거나 시작 시각이 없으면 멈춘 것으로 본다', () => {
  const now = Date.parse('2026-11-28T12:00:00Z');
  const at = (min: number) => new Date(now - min * 60_000).toISOString();
  const g = (generationStartedAt: string | null) =>
    makePost({ status: 'generating', generationStartedAt });
  expect(isStaleGeneration(g(at(10)), now)).toBe(false);
  expect(isStaleGeneration(g(at(36)), now)).toBe(true);
  expect(isStaleGeneration(g(null), now)).toBe(true);
  expect(isStaleGeneration(makePost({ status: 'draft' }), now)).toBe(false);
});
