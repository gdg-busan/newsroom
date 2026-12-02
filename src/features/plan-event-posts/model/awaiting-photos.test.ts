import { expect, test } from 'vitest';
import { makeEvent } from '@/entities/event';
import { awaitingPhotos } from './awaiting-photos';

test('앨범 링크가 있고 고른 사진이 없을 때만 사진을 기다린다', () => {
  const album = makeEvent(
    {},
    { review: { albumUrl: ' https://photos.example.com/a ', sheetUrl: '', photoCardSizes: [] } },
  );
  expect(awaitingPhotos(album, [{ selectedOrder: null }])).toBe(true);
  expect(awaitingPhotos(album, [{ selectedOrder: 1 }])).toBe(false);
  expect(
    awaitingPhotos(
      makeEvent({}, { review: { albumUrl: '  ', sheetUrl: '', photoCardSizes: [] } }),
      [],
    ),
  ).toBe(false);
});
