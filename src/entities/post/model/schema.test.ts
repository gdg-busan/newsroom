import { expect, test } from 'vitest';
import {
  generatedContentSchema,
  hasPhotoSlides,
  isStaleGeneration,
  makePost,
  photoRefsOf,
  postContentSchema,
  postSchema,
  sampleContent,
  samplePhotoContent,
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

test('저장된 글은 3~10장(사진 글은 표지·사진 8장·마무리), 생성 결과는 3~5장만 허용한다', () => {
  expect(postContentSchema.safeParse(withSlides(2)).success).toBe(false);
  expect(postContentSchema.safeParse(withSlides(3)).success).toBe(true);
  expect(postContentSchema.safeParse(withSlides(7)).success).toBe(true);
  expect(postContentSchema.safeParse(withSlides(10)).success).toBe(true);
  expect(postContentSchema.safeParse(withSlides(11)).success).toBe(false);
  expect(generatedContentSchema.safeParse(withSlides(6)).success).toBe(false);
});

test('사진 슬라이드의 사진 참조를 순서대로 모은다', () => {
  const c = samplePhotoContent();
  expect(postContentSchema.parse(c)).toEqual(c);
  expect(photoRefsOf(c)).toEqual([
    { eventId: 'e1', photoId: 'ph1' },
    { eventId: 'e1', photoId: 'ph2' },
  ]);
  expect(hasPhotoSlides(c)).toBe(true);
  expect(hasPhotoSlides(sampleContent())).toBe(false);
  expect(photoRefsOf(null)).toEqual([]);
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

test('생성 결과의 길이 제한은 스키마가 아니라 검사가 본다', () => {
  const long = withSlide0({ title: '가'.repeat(41), body: '가\n\n나\n\n다'.padEnd(181, '라') });
  expect(generatedContentSchema.safeParse(long).success).toBe(true);
});

test('저장된 글은 길이 제한을 넘어도 읽는다', () => {
  const long = withSlide0({ title: '가'.repeat(60), body: '나'.repeat(300) });
  expect(postContentSchema.safeParse(long).success).toBe(true);
  expect(postSchema.safeParse(makePost({ content: long })).success).toBe(true);
});

test('발행 상태가 없는 예전 글은 두 채널 모두 null로 읽는다', () => {
  const { publish: _p, ...old } = makePost();
  expect(postSchema.parse(old).publish).toEqual({
    instagram: null,
    threads: null,
    lockedUntil: null,
    lockedBy: null,
  });
});

test('일반 글 종류와 메모·희망 시각을 읽고, 이 필드가 없는 예전 글도 읽는다', () => {
  for (const kind of ['recruit', 'teamIntro', 'notice'] as const) {
    const parsed = postSchema.parse(
      makePost({
        kind,
        eventId: null,
        stage: null,
        memo: '메모',
        desiredAt: '2026-12-01T10:00:00+09:00',
      }),
    );
    expect(parsed).toMatchObject({ kind, memo: '메모', desiredAt: '2026-12-01T10:00:00+09:00' });
  }
  const { memo: _m, desiredAt: _d, instruction: _i, ...old } = makePost({ kind: 'news' });
  expect(postSchema.safeParse(old).success).toBe(true);
});
