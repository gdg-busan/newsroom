import type { Metadata } from 'next';
import { cardUrl } from '@/shared/lib/cards/sign.server';
import { PostDetailPage } from '@/views/post-detail';

export const metadata: Metadata = {
  title: '글 상세 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // 카드는 최대 5장이다. 미리보기는 글의 카드 수만큼만 쓴다.
  const cardUrls = [0, 1, 2, 3, 4].map((slide) => cardUrl(id, slide));
  return <PostDetailPage id={id} cardUrls={cardUrls} />;
}
