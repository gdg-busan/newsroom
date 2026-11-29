import { expect, test } from 'vitest';
import { makeEvent } from './factories';
import { eventSchema } from './schema';

test('행사 색이 없는 기존 문서는 Blue로 읽는다', () => {
  const { color: _, ...legacy } = makeEvent();
  expect(eventSchema.parse(legacy).color).toBe('blue');
});

test('정한 행사 색을 그대로 읽는다', () => {
  expect(eventSchema.parse(makeEvent({}, { color: 'red' })).color).toBe('red');
});

test('review가 없는 예전 문서는 빈 값으로 읽는다', () => {
  const { review: _, ...legacy } = makeEvent();
  expect(eventSchema.parse(legacy).review).toEqual({ albumUrl: '', sheetUrl: '' });
});

test('review에 일부 링크만 있는 문서도 빈 값을 채워 읽는다', () => {
  const doc = { ...makeEvent(), review: { sheetUrl: 'https://docs.google.com/spreadsheets/d/x' } };
  expect(eventSchema.parse(doc).review).toEqual({
    albumUrl: '',
    sheetUrl: 'https://docs.google.com/spreadsheets/d/x',
  });
});
