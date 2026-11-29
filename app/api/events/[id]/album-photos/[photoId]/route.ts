import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import {
  albumFail,
  errorName,
  loadEventAlbum,
} from '@/features/upload-review-photos/api/event-album.server';
import {
  AlbumNotPhotoError,
  fetchAlbumPhoto,
} from '@/features/upload-review-photos/api/shared-album.server';

// 앨범 읽기(리다이렉트 포함)와 사진 받기가 외부 요청마다 10초 제한이라 기본 마감보다 길게 둔다.
export const maxDuration = 60;

/**
 * 고른 사진 한 장의 1080×1350 JPEG. 화면이 보낸 주소가 아니라 앨범을 다시 읽어 찾은 주소로만 받는다(SSRF 방지).
 * 저장은 화면이 기존 `compressPhoto`·`uploadPhoto`로 한다(명세 §5.1).
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string; photoId: string }> },
) {
  try {
    await verifyOperator(req);
  } catch (e) {
    if (e instanceof OperatorError) return albumFail(e.status, e.message);
    return albumFail(401, '로그인이 필요합니다');
  }
  const { id, photoId } = await params;
  const album = await loadEventAlbum(id);
  if (album instanceof Response) return album;
  const photo = album.photos.find((p) => p.id === photoId);
  if (!photo) return albumFail(404, '앨범에 없는 사진입니다');
  try {
    const bytes = await fetchAlbumPhoto(`${photo.baseUrl}=w1080-h1350-c`);
    return new Response(bytes, {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store' },
    });
  } catch (e) {
    console.error('앨범 사진 받기 실패', id, errorName(e));
    if (e instanceof AlbumNotPhotoError) return albumFail(415, 'not_photo');
    return albumFail(502, '사진을 받지 못했습니다');
  }
}
