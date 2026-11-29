import { z } from 'zod';

export type AlbumPhoto = { id: string; baseUrl: string; width: number; height: number };

export class AlbumParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AlbumParseError';
  }
}

/*
 * 비공식 구조, 2026-11-29 실측.
 * 공유 페이지 HTML의 `AF_initDataCallback({key: 'ds:1', ..., data:[...], sideChannel: ...})`에서
 * `data[1]`이 사진 항목 배열이고, 항목의 `[0]`이 id, `[1]`이 `[baseUrl, width, height, ...]`다.
 * `data[2]`는 다음 페이지 토큰이며 없으면 빈 문자열이다.
 * 이 모양이 아닌 항목(동영상 등, 미확인)은 건너뛰고 `skipped`로 센다. 사진이 0장이면 구조가 바뀐 것으로 본다.
 * Google이 구조를 바꾸면 이 파일과 테스트(가짜 축소본)만 고친다.
 */
const DS1 = /AF_initDataCallback\(\{key: 'ds:1',[\s\S]*?data:([\s\S]*?), sideChannel:/;

const itemSchema = z
  .tuple([
    z.string().min(1),
    z.tuple([z.string().min(1), z.number(), z.number()]).rest(z.unknown()),
  ])
  .rest(z.unknown());
const dataSchema = z
  .tuple([z.unknown(), z.array(z.unknown()), z.string().nullish()])
  .rest(z.unknown());

export type SharedAlbum = { photos: AlbumPhoto[]; hasMore: boolean; skipped: number };

export function parseSharedAlbum(html: string): SharedAlbum {
  const raw = DS1.exec(html)?.[1];
  if (!raw) throw new AlbumParseError('ds:1 데이터를 찾지 못했습니다');
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new AlbumParseError('ds:1 데이터를 해석하지 못했습니다');
  }
  const parsed = dataSchema.safeParse(json);
  if (!parsed.success) throw new AlbumParseError('ds:1 데이터 모양이 다릅니다');
  const [, items, token] = parsed.data;
  const photos: AlbumPhoto[] = [];
  for (const item of items) {
    const photo = itemSchema.safeParse(item);
    if (!photo.success) continue;
    const [id, [baseUrl, width, height]] = photo.data;
    photos.push({ id, baseUrl, width, height });
  }
  if (!photos.length) throw new AlbumParseError('ds:1 데이터에 사진이 없습니다');
  return { photos, hasMore: Boolean(token), skipped: items.length - photos.length };
}
