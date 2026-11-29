import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, vi } from 'vitest';
import { fetchSharedAlbum, isAlbumLink } from './shared-album.server';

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
