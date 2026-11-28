import { expect, test } from 'vitest';
import { sampleContent } from '@/entities/post';
import { mergeRevision } from './merge-revision';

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
  expect(merged.instagram.slides[1]).toEqual(revisedAll().instagram.slides[1]);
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

test('글 전체는 고친 결과를 그대로 쓴다', () => {
  expect(mergeRevision(sampleContent(), revisedAll(), { kind: 'all' })).toEqual(revisedAll());
});

test('고친 결과에 그 카드가 없으면 원래 카드를 둔다', () => {
  const current = sampleContent();
  const revised = revisedAll();
  revised.instagram.slides = revised.instagram.slides.slice(0, 1);
  const merged = mergeRevision(current, revised, { kind: 'slide', index: 2 });
  expect(merged).toEqual(current);
});
