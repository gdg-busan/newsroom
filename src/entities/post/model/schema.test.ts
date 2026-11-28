import { expect, test } from 'vitest';
import {
  generatedContentSchema,
  isStaleGeneration,
  makePost,
  postContentSchema,
  postSchema,
  sampleContent,
} from '..';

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

test('저장된 글은 빈 문자열도 읽고, 생성 결과는 거부한다', () => {
  const c = sampleContent();
  c.instagram.slides[0] = { title: '', body: '', alt: '' };
  c.instagram.caption = '';
  c.threads.text = '';
  expect(postContentSchema.safeParse(c).success).toBe(true);
  expect(postSchema.safeParse(makePost({ content: c })).success).toBe(true);
  expect(generatedContentSchema.safeParse(c).success).toBe(false);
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

const withSlide0 = (patch: Partial<{ title: string; body: string }>) => {
  const c = sampleContent();
  c.instagram.slides[0] = { ...c.instagram.slides[0], ...patch };
  return c;
};

test('생성 결과는 제목 40자, 본문 180자·두 문단까지 허용한다', () => {
  const ok = (patch: Partial<{ title: string; body: string }>) =>
    generatedContentSchema.safeParse(withSlide0(patch)).success;
  expect(ok({ title: '가'.repeat(40) })).toBe(true);
  expect(ok({ title: '가'.repeat(41) })).toBe(false);
  expect(ok({ body: '가'.repeat(180) })).toBe(true);
  expect(ok({ body: '가'.repeat(181) })).toBe(false);
  expect(ok({ body: '가\n\n나' })).toBe(true);
  expect(ok({ body: '가\n\n나\n\n다' })).toBe(false);
});

test('저장된 글은 길이 제한을 넘어도 읽는다', () => {
  const long = withSlide0({ title: '가'.repeat(60), body: '나'.repeat(300) });
  expect(postContentSchema.safeParse(long).success).toBe(true);
  expect(postSchema.safeParse(makePost({ content: long })).success).toBe(true);
});
