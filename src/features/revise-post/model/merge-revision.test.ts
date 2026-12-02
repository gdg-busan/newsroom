import { expect, test } from 'vitest';
import { type PostContent, sampleContent, samplePhotoContent } from '@/entities/post';
import { mergeRevision, revisionSchemaFor } from './merge-revision';

const revisedAll = () => {
  const c = sampleContent();
  return {
    instagram: {
      caption: '바뀐 캡션',
      slides: c.instagram.slides.map((_s, i) => ({
        title: `새 제목 ${i}`,
        body: `새 본문 ${i}`,
        alt: `새 대체 텍스트 ${i}입니다 길게`,
      })),
    },
    threads: { text: '바뀐 스레드' },
  };
};

test('카드 하나만 고치면 나머지 카드와 캡션은 그대로다', () => {
  const current = sampleContent();
  const merged = mergeRevision(current, revisedAll(), { kind: 'slide', index: 1 });
  expect(merged.instagram.slides[0]).toEqual(current.instagram.slides[0]);
  expect(merged.instagram.slides[1]).toEqual({
    ...revisedAll().instagram.slides[1],
    layout: 'body',
  });
  expect(merged.instagram.slides[2]).toEqual(current.instagram.slides[2]);
  expect(merged.instagram.caption).toBe(current.instagram.caption);
  expect(merged.threads).toEqual(current.threads);
});

test('캡션만 고치면 카드와 스레드는 그대로다', () => {
  const current = sampleContent();
  const merged = mergeRevision(current, revisedAll(), { kind: 'caption' });
  expect(merged.instagram.caption).toBe('바뀐 캡션');
  expect(merged.instagram.slides).toEqual(current.instagram.slides);
  expect(merged.threads).toEqual(current.threads);
});

test('스레드만 고치면 인스타그램은 그대로다', () => {
  const current = sampleContent();
  const merged = mergeRevision(current, revisedAll(), { kind: 'threads' });
  expect(merged.threads.text).toBe('바뀐 스레드');
  expect(merged.instagram).toEqual(current.instagram);
});

test('글 전체는 고친 결과를 쓰되 카드 틀은 원래 글을 따른다', () => {
  const expected = revisedAll();
  expected.instagram.slides = expected.instagram.slides.map((s, i) => ({
    ...s,
    layout: sampleContent().instagram.slides[i].layout,
  }));
  expect(mergeRevision(sampleContent(), revisedAll(), { kind: 'all' })).toEqual(expected);
});

test('AI 수정은 카드 틀을 바꾸지 않고, 틀이 없는 예전 카드에는 틀을 넣지 않는다', () => {
  const current = sampleContent();
  current.instagram.slides[1].layout = 'info';
  const revised: PostContent = revisedAll();
  revised.instagram.slides = revised.instagram.slides.map((s) => ({ ...s, layout: 'dday' }));
  const slide = mergeRevision(current, revised, { kind: 'slide', index: 1 });
  expect(slide.instagram.slides[1]).toMatchObject({ title: '새 제목 1', layout: 'info' });
  const all = mergeRevision(current, revised, { kind: 'all' });
  expect(all.instagram.slides.map((s) => s.layout)).toEqual(['cover', 'info', 'cta']);

  const legacy = sampleContent();
  for (const s of legacy.instagram.slides) delete s.layout;
  const merged = mergeRevision(legacy, revised, { kind: 'all' });
  for (const s of merged.instagram.slides) expect('layout' in s).toBe(false);
});

test('고친 결과에 그 카드가 없으면 원래 카드를 둔다', () => {
  const current = sampleContent();
  const revised = revisedAll();
  revised.instagram.slides = revised.instagram.slides.slice(0, 1);
  const merged = mergeRevision(current, revised, { kind: 'slide', index: 2 });
  expect(merged).toEqual(current);
});

/** Claude가 사진 카드까지 글자 카드로 바꾸고 사진 참조를 지운 결과. */
const revisedPhoto = (): PostContent => ({
  instagram: {
    caption: '바뀐 캡션',
    slides: samplePhotoContent().instagram.slides.map((_s, i) => ({
      title: `새 제목 ${i}`,
      body: `새 본문 ${i}`,
      alt: `새 대체 텍스트 ${i}입니다 길게`,
    })),
  },
  threads: { text: '바뀐 스레드' },
});

test('사진 카드를 고치면 설명과 대체 텍스트만 바뀐다', () => {
  const current = samplePhotoContent();
  const merged = mergeRevision(current, revisedPhoto(), { kind: 'slide', index: 1 });
  expect(merged.instagram.slides[1]).toEqual({
    ...current.instagram.slides[1],
    body: '새 본문 1',
    alt: '새 대체 텍스트 1입니다 길게',
  });
});

test('전체를 고쳐도 사진 카드의 위치와 사진은 그대로다', () => {
  const current = samplePhotoContent();
  const merged = mergeRevision(current, revisedPhoto(), { kind: 'all' });
  expect(merged.instagram.slides.map((s) => s.photo)).toEqual(
    current.instagram.slides.map((s) => s.photo),
  );
  expect(merged.instagram.slides[1]).toMatchObject({ title: '', body: '새 본문 1' });
  expect(merged.instagram.slides[0].title).toBe('새 제목 0');
  expect(merged.instagram.caption).toBe('바뀐 캡션');
});

test('사진 글의 검증 스키마는 원래 장수를 받고 사진 카드의 빈 제목을 받는다', () => {
  const current = samplePhotoContent();
  const schema = revisionSchemaFor(current);
  const ok = revisedPhoto();
  ok.instagram.slides[1] = { title: '', body: '', alt: '사진 대체 텍스트입니다 길게' };
  expect(schema.safeParse(ok).success).toBe(true);
  const short = revisedPhoto();
  short.instagram.slides.pop();
  expect(schema.safeParse(short).success).toBe(false);
  const noAlt = revisedPhoto();
  noAlt.instagram.slides[1].alt = '';
  expect(schema.safeParse(noAlt).success).toBe(false);
  // 사진이 없는 글은 지금 생성 스키마를 그대로 쓴다.
  expect(revisionSchemaFor(sampleContent()).safeParse(ok).success).toBe(false);
});

test('사진 글의 검증 스키마도 글자 카드의 빈 제목·본문은 거부한다', () => {
  const schema = revisionSchemaFor(samplePhotoContent());
  const emptyText = revisedPhoto();
  emptyText.instagram.slides[0].title = '';
  expect(schema.safeParse(emptyText).success).toBe(false);
  const emptyBody = revisedPhoto();
  emptyBody.instagram.slides[3].body = '';
  expect(schema.safeParse(emptyBody).success).toBe(false);
});

// 회귀 방지용: 예전 코드도 사진 카드를 통째로 펼쳐 담아 통과한다.
test('AI 수정은 사진 카드의 추가 사진(extraPhotos)을 지우지 않는다', () => {
  const current = samplePhotoContent();
  const extraPhotos = [{ eventId: 'e1', photoId: 'ph3' }];
  current.instagram.slides[1] = { ...current.instagram.slides[1], extraPhotos };
  const revised = structuredClone(current);
  revised.instagram.slides = revised.instagram.slides.map(({ title, body, alt }) => ({
    title,
    body: `${body} 고침`,
    alt: `${alt} 고침`,
  }));
  for (const scope of [{ kind: 'all' }, { kind: 'slide', index: 1 }] as const) {
    const merged = mergeRevision(current, revised, scope);
    expect(merged.instagram.slides[1]).toMatchObject({
      extraPhotos,
      alt: revised.instagram.slides[1].alt,
    });
  }
});
