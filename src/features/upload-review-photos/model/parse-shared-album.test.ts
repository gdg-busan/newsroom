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
    skipped: 0,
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

test('ds:1 데이터 자체가 다르면 AlbumParseError를 던진다', () => {
  expect(() =>
    parseSharedAlbum(fixture.replace('data:[null,[["fake-photo-1"', 'data:[null,{["fake-photo-1"')),
  ).toThrow(AlbumParseError);
  expect(() => parseSharedAlbum(fixture.replace('data:[null,[[', 'data:[null,"x",[['))).toThrow(
    AlbumParseError,
  );
});

test('사진 모양이 아닌 항목(동영상 등)은 건너뛰고 수를 센다', () => {
  const html = fixture
    .replace('4032,3024', '"4032",3024')
    .replace('[["fake-photo-1"', '[["fake-video-1",null,1764400000000],["fake-photo-1"');
  const album = parseSharedAlbum(html);
  expect(album.photos.map((p) => p.id)).toEqual(['fake-photo-2', 'fake-photo-3']);
  expect(album.skipped).toBe(2);
});

test('올바른 사진이 0장이면 AlbumParseError를 던진다', () => {
  const html = fixture.replace(/,(\d{4}),(\d{4}),null/g, ',"$1",$2,null');
  expect(() => parseSharedAlbum(html)).toThrow(AlbumParseError);
  expect(() =>
    parseSharedAlbum(fixture.replace(/data:\[null,\[\[[\s\S]*?\]\],""/, 'data:[null,[],""')),
  ).toThrow(AlbumParseError);
});
