import type { Metadata } from 'next';
import { PostNewPage } from '@/views/post-new';

export const metadata: Metadata = {
  title: '새 글 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <PostNewPage />;
}
