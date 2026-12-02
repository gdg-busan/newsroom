import { expect, test } from 'vitest';
import {
  assemblePhotoContent,
  type GeneratedPhotoContent,
  generatedContentSchema,
  hasPhotoSlides,
  isStaleGeneration,
  makePost,
  photoCardsOf,
  photoRefsOf,
  postContentSchema,
  postSchema,
  sampleContent,
  samplePhotoContent,
  toPhotoDraft,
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

const photoDraft: GeneratedPhotoContent = {
  cover: { title: '표지', body: '표지 본문', alt: '표지 카드' },
  closing: { title: '마무리', body: '마무리 본문', alt: '마무리 카드' },
  photoAlts: ['사진 1', '사진 2', '사진 3'],
  photoCaptions: ['설명 1', '설명 2', '설명 3'],
  caption: '캡션',
  threads: { text: '스레드' },
};
const refs = ['b', 'a', 'c'].map((photoId) => ({ eventId: 'e1', photoId }));
const singles = refs.map((r) => [r]);

test('사진 글은 표지 → 고른 순서대로 사진 → 마무리로 조립하고 사진 카드에는 설명과 대체 텍스트를 둔다', () => {
  const c = assemblePhotoContent(photoDraft, singles);
  expect(c.instagram.slides).toHaveLength(5);
  expect(photoRefsOf(c)).toEqual(refs);
  expect(c.instagram.slides[0]).toEqual({ ...photoDraft.cover, layout: 'photoCover' });
  expect(c.instagram.slides[4]).toEqual({ ...photoDraft.closing, layout: 'photoClosing' });
  expect(c.instagram.slides[2]).toEqual({
    title: '',
    body: '설명 2',
    alt: '사진 2',
    photo: refs[1],
    layout: 'photo',
  });
  expect(postContentSchema.parse(c)).toEqual(c);
  expect(toPhotoDraft(c)).toEqual(photoDraft);
});

test('대체 텍스트가 모자라면 빈 칸으로 두고, 사진 글 모양이 아니면 초안 형식으로 바꾸지 않는다', () => {
  const c = assemblePhotoContent(
    { ...photoDraft, photoAlts: ['하나'], photoCaptions: [] },
    singles,
  );
  expect(c.instagram.slides.map((s) => s.alt).slice(1, 4)).toEqual(['하나', '', '']);
  expect(c.instagram.slides.map((s) => s.body).slice(1, 4)).toEqual(['', '', '']);
  expect(toPhotoDraft(sampleContent())).toBeNull();
  const mixed = samplePhotoContent();
  mixed.instagram.slides.splice(2, 0, { title: '끼운 글', body: '본문', alt: '카드' });
  expect(toPhotoDraft(mixed)).toBeNull();
});

test('layout·highlight가 없는 예전 카드도 읽는다', () => {
  const c = sampleContent();
  delete c.instagram.slides[0].layout;
  expect(postContentSchema.parse(c).instagram.slides[0].layout).toBeUndefined();
  c.instagram.slides[0] = { ...c.instagram.slides[0], layout: 'info', highlight: '첫' };
  expect(postContentSchema.parse(c).instagram.slides[0]).toMatchObject({
    layout: 'info',
    highlight: '첫',
  });
  c.instagram.slides[0] = { ...c.instagram.slides[0], layout: 'nope' as never };
  expect(postContentSchema.safeParse(c).success).toBe(false);
});

test('생성 결과는 카드마다 사진 틀이 아닌 layout을 받는다', () => {
  expect(generatedContentSchema.safeParse(sampleContent()).success).toBe(true);
  const photoLayout = sampleContent();
  photoLayout.instagram.slides[0].layout = 'photoCover';
  expect(generatedContentSchema.safeParse(photoLayout).success).toBe(false);
  const noLayout = sampleContent();
  delete noLayout.instagram.slides[1].layout;
  expect(generatedContentSchema.safeParse(noLayout).success).toBe(false);
});

test('여러 장 카드는 첫 사진을 photo, 나머지를 extraPhotos에 두고 사진 참조는 카드 순서대로 모두 모은다', () => {
  const more = ['d', 'e', 'f'].map((photoId) => ({ eventId: 'e1', photoId }));
  const cards = [[refs[0], refs[1]], [refs[2]], more];
  const c = assemblePhotoContent(photoDraft, cards);
  expect(c.instagram.slides).toHaveLength(5);
  expect(c.instagram.slides[1]).toMatchObject({ photo: refs[0], extraPhotos: [refs[1]] });
  expect(c.instagram.slides[2]).not.toHaveProperty('extraPhotos');
  expect(c.instagram.slides[3]).toMatchObject({ photo: more[0], extraPhotos: more.slice(1) });
  expect(photoCardsOf(c)).toEqual(cards);
  expect(photoRefsOf(c)).toEqual([...refs, ...more]);
  expect(postContentSchema.parse(c)).toEqual(c);
  expect(toPhotoDraft(c)).toEqual(photoDraft);
});
