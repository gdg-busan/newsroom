import { expect, test } from 'vitest';
import { makeEvent } from './factories';
import { CARD_THEME_LABELS, eventSchema } from './schema';

test('행사 색이 없는 기존 문서는 Blue로 읽는다', () => {
  const { color: _, ...legacy } = makeEvent();
  expect(eventSchema.parse(legacy).color).toBe('blue');
});

test('정한 행사 색을 그대로 읽는다', () => {
  expect(eventSchema.parse(makeEvent({}, { color: 'red' })).color).toBe('red');
});

test('review가 없는 예전 문서는 빈 값으로 읽는다', () => {
  const { review: _, ...legacy } = makeEvent();
  expect(eventSchema.parse(legacy).review).toEqual({
    albumUrl: '',
    sheetUrl: '',
    photoCardSizes: [],
  });
});

test('review에 일부 링크만 있는 문서도 빈 값을 채워 읽는다', () => {
  const doc = { ...makeEvent(), review: { sheetUrl: 'https://docs.google.com/spreadsheets/d/x' } };
  expect(eventSchema.parse(doc).review).toEqual({
    albumUrl: '',
    sheetUrl: 'https://docs.google.com/spreadsheets/d/x',
    photoCardSizes: [],
  });
});

test('카드 테마가 없는 기존 문서는 Build with AI로 읽는다', () => {
  const { cardTheme: _, ...legacy } = makeEvent();
  expect(eventSchema.parse(legacy).cardTheme).toBe('buildWithAi');
  expect(eventSchema.parse(makeEvent({}, { cardTheme: 'devfest' })).cardTheme).toBe('devfest');
  expect(CARD_THEME_LABELS.ioExtended).toBe('I/O Extended');
});

test('정한 사진 카드 묶음을 그대로 읽는다', () => {
  const doc = { ...makeEvent(), review: { albumUrl: '', sheetUrl: '', photoCardSizes: [2, 4] } };
  expect(eventSchema.parse(doc).review.photoCardSizes).toEqual([2, 4]);
});
