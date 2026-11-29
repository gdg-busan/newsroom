import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { AlbumParseError, parseSharedAlbum } from './parse-shared-album';

const fixture = readFileSync(join(__dirname, '__fixtures__/shared-album.html'), 'utf8');

test('ds:1 데이터에서 사진과 다음 페이지 여부를 읽는다', () => {
  expect(parseSharedAlbum(fixture)).toEqual({
    photos: [
      {
        id: 'fake-photo-1',
        baseUrl: 'https://lh3.googleusercontent.com/pw/FAKE1',
        width: 4032,
        height: 3024,
      },
      {
        id: 'fake-photo-2',
        baseUrl: 'https://lh3.googleusercontent.com/pw/FAKE2',
        width: 3024,
        height: 4032,
      },
      {
        id: 'fake-photo-3',
        baseUrl: 'https://lh3.googleusercontent.com/pw/FAKE3',
        width: 1080,
        height: 1350,
      },
    ],
    hasMore: false,
  });
});

test('다음 페이지 토큰이 있으면 hasMore가 true다', () => {
  const html = fixture.replace(']],"",["fake-album"', ']],"fake-next-token",["fake-album"');
  expect(parseSharedAlbum(html).hasMore).toBe(true);
});

test('ds:1이 없으면 AlbumParseError를 던진다', () => {
  expect(() => parseSharedAlbum(fixture.replace("key: 'ds:1'", "key: 'ds:9'"))).toThrow(
    AlbumParseError,
  );
  expect(() => parseSharedAlbum('<html></html>')).toThrow(AlbumParseError);
});

test('데이터 모양이 다르면 AlbumParseError를 던진다', () => {
  expect(() => parseSharedAlbum(fixture.replace('4032,3024', '"4032",3024'))).toThrow(
    AlbumParseError,
  );
  expect(() =>
    parseSharedAlbum(fixture.replace('data:[null,[["fake-photo-1"', 'data:[null,{["fake-photo-1"')),
  ).toThrow(AlbumParseError);
});
