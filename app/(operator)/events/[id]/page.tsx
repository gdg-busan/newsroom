import type { Metadata } from 'next';
import { EventDetailPage } from '@/views/event-detail';

export const metadata: Metadata = {
  title: '행사 상세 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EventDetailPage id={id} />;
}
