import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { albumFail, loadEventAlbum } from '@/features/upload-review-photos/api/event-album.server';

// 앨범 읽기(리다이렉트 포함)와 사진 받기가 외부 요청마다 10초 제한이라 기본 마감보다 길게 둔다.
export const maxDuration = 60;

/** 행사 앨범의 사진 id와 미리보기·크게 보기 주소. 크게 보기는 가져올 사진과 같은 자르기다(명세 §9). 고를 때마다 새로 읽고 저장하지 않는다(명세 §5.1). */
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
    photos: album.photos.map((p) => ({
      id: p.id,
      thumbUrl: `${p.baseUrl}=w300-h375-c`,
      viewUrl: `${p.baseUrl}=w1080-h1350-c`,
    })),
    hasMore: album.hasMore,
  });
}
