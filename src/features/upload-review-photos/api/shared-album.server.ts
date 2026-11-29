import { googlePhotosOrigin } from '@/shared/config/env.server';
import { type AlbumPhoto, parseSharedAlbum } from '../model/parse-shared-album';

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;
const MAX_PAGE_BYTES = 5 * 1024 * 1024;

/** 앨범을 받지 못했다. 메시지에는 주소를 넣지 않는다(로그에 오류 이름과 메시지만 남긴다). */
export class AlbumFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AlbumFetchError';
  }
}

const toUrl = (url: string, base?: string): URL | null => {
  try {
    return new URL(url, base);
  } catch {
    return null;
  }
};

const isSharePage = (url: URL) =>
  url.origin === googlePhotosOrigin('share') && url.pathname.startsWith('/share/');

/** 짧은 링크(`photos.app.goo.gl/…`) 또는 공유 페이지(`photos.google.com/share/…`)인지. 둘 다 https만 받는다. */
export function isAlbumLink(url: string): boolean {
  const parsed = toUrl(url);
  if (!parsed || parsed.username || parsed.password) return false;
  return (
    (parsed.origin === googlePhotosOrigin('link') && parsed.pathname.length > 1) ||
    isSharePage(parsed)
  );
}

async function readText(res: Response): Promise<string> {
  if (Number(res.headers.get('Content-Length')) > MAX_PAGE_BYTES) {
    throw new AlbumFetchError('공유 페이지가 너무 큽니다');
  }
  if (!res.body) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.byteLength;
    if (size > MAX_PAGE_BYTES) {
      await res.body.cancel().catch(() => {});
      throw new AlbumFetchError('공유 페이지가 너무 큽니다');
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * 공유 앨범의 사진 목록을 읽는다. 짧은 링크는 리다이렉트를 직접 따라가며 공유 페이지로 가는 이동만 따른다.
 * `User-Agent: curl/8`을 보낸다(2026-11-29 실측: 브라우저 UA에는 302 대신 JS 중간 페이지가 온다).
 */
export async function fetchSharedAlbum(
  albumUrl: string,
  deps: { fetch?: typeof fetch } = {},
): Promise<{ photos: AlbumPhoto[]; hasMore: boolean }> {
  const fetchImpl = deps.fetch ?? fetch;
  if (!isAlbumLink(albumUrl)) throw new AlbumFetchError('앨범 링크가 아닙니다');
  let url = albumUrl;
  for (let redirects = 0; ; redirects++) {
    const res = await fetchImpl(url, {
      redirect: 'manual',
      headers: { 'User-Agent': 'curl/8', 'Accept-Language': 'ko' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      await res.body?.cancel().catch(() => {});
      const next = toUrl(res.headers.get('Location') ?? '', url);
      if (!next || !isSharePage(next))
        throw new AlbumFetchError('공유 페이지가 아닌 곳으로 이동합니다');
      if (redirects >= MAX_REDIRECTS) throw new AlbumFetchError('리다이렉트가 너무 많습니다');
      url = next.href;
      continue;
    }
    if (!res.ok) throw new AlbumFetchError(`공유 페이지 응답 ${res.status}`);
    return parseSharedAlbum(await readText(res));
  }
}
