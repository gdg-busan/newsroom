import { googlePhotosOrigin } from '@/shared/config/env.server';
import { parseSharedAlbum, type SharedAlbum } from '../model/parse-shared-album';

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;
const MAX_PAGE_BYTES = 5 * 1024 * 1024;
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

/** 앨범을 받지 못했다. 메시지에는 주소를 넣지 않는다(로그에 오류 이름과 메시지만 남긴다). */
export class AlbumFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AlbumFetchError';
  }
}

/** 사진 주소가 JPEG가 아닌 것을 돌려줬다(동영상 등). */
export class AlbumNotPhotoError extends Error {
  constructor() {
    super('JPEG 사진이 아닙니다');
    this.name = 'AlbumNotPhotoError';
  }
}

/** 주소를 해석하되 사용자 정보(`user@`)가 붙은 주소는 받지 않는다. */
const toUrl = (url: string, base?: string): URL | null => {
  try {
    const parsed = new URL(url, base);
    return parsed.username || parsed.password ? null : parsed;
  } catch {
    return null;
  }
};

const isSharePage = (url: URL) =>
  url.origin === googlePhotosOrigin('share') && url.pathname.startsWith('/share/');

/** 짧은 링크(`photos.app.goo.gl/…`) 또는 공유 페이지(`photos.google.com/share/…`)인지. 둘 다 https만 받는다. */
export function isAlbumLink(url: string): boolean {
  const parsed = toUrl(url);
  if (!parsed) return false;
  return (
    (parsed.origin === googlePhotosOrigin('link') && parsed.pathname.length > 1) ||
    isSharePage(parsed)
  );
}

/** 본문을 `max` 바이트까지만 읽는다. 넘으면 읽기를 멈추고(`for await`를 빠져나가면 스트림이 취소된다) 거부한다. */
async function readCapped(res: Response, max: number, tooBigMessage: string): Promise<Buffer> {
  const tooBig = new AlbumFetchError(tooBigMessage);
  if (Number(res.headers.get('Content-Length')) > max) {
    await res.body?.cancel().catch(() => {});
    throw tooBig;
  }
  if (!res.body) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.byteLength;
    if (size > max) throw tooBig;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/**
 * 공유 앨범의 사진 목록을 읽는다. 짧은 링크는 리다이렉트를 직접 따라가며 공유 페이지로 가는 이동만 따른다.
 * `User-Agent: curl/8`을 보낸다(2026-11-29 실측: 브라우저 UA에는 302 대신 JS 중간 페이지가 온다).
 */
export async function fetchSharedAlbum(
  albumUrl: string,
  deps: { fetch?: typeof fetch } = {},
): Promise<SharedAlbum> {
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
      const location = res.headers.get('Location');
      if (!location) throw new AlbumFetchError('리다이렉트 주소가 없습니다');
      const next = toUrl(location, url);
      if (!next || !isSharePage(next))
        throw new AlbumFetchError('공유 페이지가 아닌 곳으로 이동합니다');
      if (redirects >= MAX_REDIRECTS) throw new AlbumFetchError('리다이렉트가 너무 많습니다');
      url = next.href;
      continue;
    }
    if (!res.ok) throw new AlbumFetchError(`공유 페이지 응답 ${res.status}`);
    return parseSharedAlbum(
      (await readCapped(res, MAX_PAGE_BYTES, '공유 페이지가 너무 큽니다')).toString('utf8'),
    );
  }
}

/** 앨범 사진 주소에서 JPEG 바이트를 받는다. 사진 호스트(`lh3.googleusercontent.com`)만 요청하고 리다이렉트는 따르지 않는다. */
export async function fetchAlbumPhoto(
  photoUrl: string,
  deps: { fetch?: typeof fetch } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const fetchImpl = deps.fetch ?? fetch;
  const url = toUrl(photoUrl);
  if (url?.origin !== googlePhotosOrigin('image'))
    throw new AlbumFetchError('사진 주소가 아닙니다');
  const res = await fetchImpl(url.href, {
    redirect: 'error',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    throw new AlbumFetchError(`사진 응답 ${res.status}`);
  }
  const type = res.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'image/jpeg') {
    await res.body?.cancel().catch(() => {});
    throw new AlbumNotPhotoError();
  }
  return new Uint8Array(await readCapped(res, MAX_PHOTO_BYTES, '사진이 너무 큽니다'));
}
