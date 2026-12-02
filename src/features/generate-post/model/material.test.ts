import { expect, test } from 'vitest';
import { makeEvent } from '@/entities/event';
import { buildEventMaterial } from './material';

test('미확정 값은 재료에 없다', () => {
  const e = makeEvent(
    {
      date: { value: '2026-11-21', confirmed: true },
      venue: { value: '엘리스랩', confirmed: false },
    },
    { purpose: '빌더 경험 공유' },
  );
  const m = buildEventMaterial(e, 'recruitOpen');
  expect(m.info).toEqual({ date: '2026-11-21' });
  expect(m.usedFields).toEqual(['date']);
  expect(m.material).not.toContain('엘리스랩');
  expect(m.material).toContain('빌더 경험 공유');
  expect(m.material).toContain('모집 오픈');
});

test('회고와 만족도는 회고 단계에서만 쓴다', () => {
  const e = makeEvent({}, { retro: '쉬는 시간 부족', surveySummary: '평균 4.7' });
  expect(buildEventMaterial(e, 'recruitOpen').material).not.toContain('평균 4.7');
  expect(buildEventMaterial(e, 'review').material).toContain('평균 4.7');
  expect(buildEventMaterial(e, 'review').material).toContain('쉬는 시간 부족');
});

test('앨범 링크는 회고 단계에서만 쓴다', () => {
  const e = makeEvent(
    {},
    { review: { albumUrl: 'https://photos.example.com/a', sheetUrl: '', photoCardSizes: [] } },
  );
  expect(buildEventMaterial(e, 'dayBefore').material).not.toContain('photos.example.com');
  expect(buildEventMaterial(e, 'review').material).toContain(
    '앨범 링크: https://photos.example.com/a',
  );
  expect(buildEventMaterial(e, 'review').allowedUrls).toEqual(['https://photos.example.com/a']);
  expect(buildEventMaterial(e, 'dayBefore').allowedUrls).toEqual([]);
});
