import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { albumFail, loadEventAlbum } from '@/features/upload-review-photos/api/event-album.server';

/** 행사 앨범의 사진 id와 미리보기 주소. 고를 때마다 새로 읽고 저장하지 않는다(명세 §5.1). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await verifyOperator(req);
  } catch (e) {
    if (e instanceof OperatorError) return albumFail(e.status, e.message);
    return albumFail(401, '로그인이 필요합니다');
  }
  const album = await loadEventAlbum((await params).id);
  if (album instanceof Response) return album;
  return Response.json({
    photos: album.photos.map((p) => ({ id: p.id, thumbUrl: `${p.baseUrl}=w300-h375-c` })),
    hasMore: album.hasMore,
  });
}
