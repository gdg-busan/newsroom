import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import {
  AlbumFetchError,
  AlbumNotPhotoError,
  fetchAlbumPhoto,
  fetchSharedAlbum,
  isAlbumLink,
} from './shared-album.server';

const html = readFileSync(join(__dirname, '../model/__fixtures__/shared-album.html'), 'utf8');
const SHORT = 'https://photos.app.goo.gl/FakeShortLink';
const SHARE = 'https://photos.google.com/share/FAKE-ALBUM?key=FAKE-KEY';

const redirect = (location: string) =>
  new Response(null, { status: 302, headers: { Location: location } });

test('isAlbumLink는 https 짧은 링크와 공유 페이지만 받는다', () => {
  expect(isAlbumLink(SHORT)).toBe(true);
  expect(isAlbumLink(SHARE)).toBe(true);
  expect(isAlbumLink('http://photos.app.goo.gl/FakeShortLink')).toBe(false);
  expect(isAlbumLink('https://photos.app.goo.gl.evil.example/x')).toBe(false);
  expect(isAlbumLink('https://example.com/share/x')).toBe(false);
  expect(isAlbumLink('https://photos.google.com/u/0/share/FAKE-ALBUM')).toBe(false);
  expect(isAlbumLink('https://photos.google.com/album/FAKE')).toBe(false);
  expect(isAlbumLink('not a url')).toBe(false);
  expect(isAlbumLink('https://photos.google.com.evil/share/x')).toBe(false);
  expect(isAlbumLink('https://photos.google.com:8443/share/x')).toBe(false);
  expect(isAlbumLink('https://user@photos.google.com/share/x')).toBe(false);
  expect(isAlbumLink('https://user:pw@photos.app.goo.gl/x')).toBe(false);
});

test('짧은 링크의 리다이렉트를 따라가 공유 페이지를 읽는다', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(redirect('https://photos.google.com/share/FAKE-ALBUM?key=FAKE-KEY&a=1'))
    .mockResolvedValueOnce(redirect('/share/FAKE-ALBUM?key=FAKE-KEY'))
    .mockResolvedValueOnce(new Response(html, { status: 200 }));
  const album = await fetchSharedAlbum(SHORT, { fetch });
  expect(album.photos.map((p) => p.id)).toEqual(['fake-photo-1', 'fake-photo-2', 'fake-photo-3']);
  expect(album.hasMore).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(3);
  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe(SHORT);
  expect(init?.redirect).toBe('manual');
  expect(init?.signal).toBeInstanceOf(AbortSignal);
  expect(new Headers(init?.headers).get('User-Agent')).toBe('curl/8');
  expect(fetch.mock.calls[2][0]).toBe(SHARE);
  expect(new Headers(fetch.mock.calls[2][1]?.headers).get('Accept-Language')).toBe('ko');
});

test('요청마다 10초 제한 신호를 넘긴다', async () => {
  const timeout = vi.spyOn(AbortSignal, 'timeout');
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(html));
  await fetchSharedAlbum(SHARE, { fetch });
  expect(timeout).toHaveBeenCalledWith(10_000);
  expect(fetch.mock.calls[0][1]?.signal).toBe(timeout.mock.results[0].value);
  timeout.mockRestore();
});

test('앨범 링크가 아니면 요청하지 않고 거부한다', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>();
  await expect(fetchSharedAlbum('https://example.com/share/x', { fetch })).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});

test('공유 페이지 밖으로 가는 리다이렉트는 거부한다', async () => {
  for (const location of [
    'https://example.com/share/x',
    'https://photos.google.com/u/0/share/x',
    'http://photos.google.com/share/x',
    'https://photos.google.com.evil/share/x',
    'https://photos.google.com:8443/share/x',
    'https://user@photos.google.com/share/x',
  ]) {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(redirect(location));
    await expect(fetchSharedAlbum(SHORT, { fetch })).rejects.toThrow();
    expect(fetch).toHaveBeenCalledTimes(1);
  }
});

test('4번째 리다이렉트는 따르지 않는다', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => redirect(SHARE));
  await expect(fetchSharedAlbum(SHORT, { fetch })).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(4);
});

test('성공이 아닌 응답은 거부한다', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(new Response('', { status: 404 }));
  await expect(fetchSharedAlbum(SHARE, { fetch })).rejects.toThrow();
});

test('5MB를 넘는 공유 페이지는 거부한다', async () => {
  const big = html + 'x'.repeat(5 * 1024 * 1024);
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(big));
  await expect(fetchSharedAlbum(SHARE, { fetch })).rejects.toThrow();
  const declared = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(
      new Response(html, { headers: { 'Content-Length': String(6 * 1024 * 1024) } }),
    );
  await expect(fetchSharedAlbum(SHARE, { fetch: declared })).rejects.toThrow();
});

test('Location이 없는 리다이렉트는 바로 거부한다', async () => {
  for (const res of [
    () => new Response(null, { status: 302 }),
    () => new Response(null, { status: 302, headers: { Location: '' } }),
  ]) {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => res());
    await expect(fetchSharedAlbum(SHARE, { fetch })).rejects.toThrow(AlbumFetchError);
    expect(fetch).toHaveBeenCalledTimes(1);
  }
});

const PHOTO = 'https://lh3.googleusercontent.com/pw/FAKE1=w1080-h1350-c';
const jpeg = (body: BodyInit, type = 'image/jpeg') =>
  new Response(body, { headers: { 'Content-Type': type } });

test('사진 주소에서 JPEG 바이트를 받는다', async () => {
  const timeout = vi.spyOn(AbortSignal, 'timeout');
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(jpeg(new Uint8Array([1, 2, 3])));
  expect([...(await fetchAlbumPhoto(PHOTO, { fetch }))]).toEqual([1, 2, 3]);
  expect(fetch.mock.calls[0][0]).toBe(PHOTO);
  expect(fetch.mock.calls[0][1]?.redirect).toBe('error');
  expect(timeout).toHaveBeenCalledWith(10_000);
  timeout.mockRestore();
});

test('사진 호스트가 아니면 요청하지 않는다', async () => {
  for (const url of [
    'https://lh3.googleusercontent.com.evil/x',
    'http://lh3.googleusercontent.com/x',
    'https://lh4.googleusercontent.com/x',
    'https://user@lh3.googleusercontent.com/x',
    'https://lh3.googleusercontent.com:8443/x',
    'not a url',
  ]) {
    const fetch = vi.fn<typeof globalThis.fetch>();
    await expect(fetchAlbumPhoto(url, { fetch })).rejects.toThrow(AlbumFetchError);
    expect(fetch).not.toHaveBeenCalled();
  }
});

test('JPEG가 아닌 응답은 AlbumNotPhotoError다', async () => {
  for (const type of ['image/png', 'video/mp4', 'text/html']) {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(jpeg('x', type));
    await expect(fetchAlbumPhoto(PHOTO, { fetch })).rejects.toThrow(AlbumNotPhotoError);
  }
  const ok = vi.fn<typeof globalThis.fetch>().mockResolvedValue(jpeg('x', 'image/jpeg; q=1'));
  await expect(fetchAlbumPhoto(PHOTO, { fetch: ok })).resolves.toBeInstanceOf(Uint8Array);
});

test('성공이 아니거나 2MB를 넘는 사진은 거부한다', async () => {
  const cases = [
    new Response('', { status: 404 }),
    jpeg(new Uint8Array(2 * 1024 * 1024 + 1)),
    new Response('x', {
      headers: { 'Content-Type': 'image/jpeg', 'Content-Length': String(3 * 1024 * 1024) },
    }),
  ];
  for (const res of cases) {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(res);
    await expect(fetchAlbumPhoto(PHOTO, { fetch })).rejects.toThrow(AlbumFetchError);
  }
});
