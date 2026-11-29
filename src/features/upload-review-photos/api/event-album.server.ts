import { adminDb } from '@/shared/lib/firebase/admin.server';
import { AlbumParseError, type SharedAlbum } from '../model/parse-shared-album';
import { fetchSharedAlbum, isAlbumLink } from './shared-album.server';

export const albumFail = (status: number, error: string) => Response.json({ error }, { status });

/** 로그에는 오류 이름만 남긴다. 메시지·원인에는 호스트나 주소가 들어갈 수 있다. */
export const errorName = (e: unknown) => (e instanceof Error ? e.name : 'unknown');

/**
 * 행사 문서에 저장된 「구글 포토 앨범 링크」(`review.albumUrl`)로 앨범을 읽는다. 링크는 요청에서 받지 않는다.
 * 실패하면 라우트가 그대로 돌려줄 응답을 돌려준다.
 */
export async function loadEventAlbum(eventId: string): Promise<SharedAlbum | Response> {
  const snap = await adminDb().doc(`events/${eventId}`).get();
  if (!snap.exists) return albumFail(404, '행사를 찾지 못했습니다');
  const stored = snap.get('review.albumUrl');
  const albumUrl = typeof stored === 'string' ? stored.trim() : '';
  if (!albumUrl || !isAlbumLink(albumUrl))
    return albumFail(400, '행사에 구글 포토 앨범 링크가 없습니다');
  try {
    const album = await fetchSharedAlbum(albumUrl);
    if (album.skipped) console.warn('앨범에서 사진이 아닌 항목을 건너뜀', eventId, album.skipped);
    return album;
  } catch (e) {
    console.error('앨범 읽기 실패', eventId, errorName(e));
    if (e instanceof AlbumParseError) return albumFail(502, 'album_unreadable');
    return albumFail(502, '구글 포토 앨범을 불러오지 못했습니다');
  }
}
