import type { Metadata } from 'next';
import { SLIDES_MAX } from '@/entities/post';
import { cardUrl } from '@/shared/lib/cards/sign.server';
import { PostDetailPage } from '@/views/post-detail';

export const metadata: Metadata = {
  title: '글 상세 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // 카드는 최대 10장이다(사진 글). 미리보기는 글의 카드 수만큼만 쓴다.
  const cardUrls = Array.from({ length: SLIDES_MAX }, (_, slide) => cardUrl(id, slide));
  return <PostDetailPage id={id} cardUrls={cardUrls} />;
}
