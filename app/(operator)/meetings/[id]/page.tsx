import type { Metadata } from 'next';
import { MeetingPage } from '@/views/meeting';

export const metadata: Metadata = {
  title: '회의록 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MeetingPage id={id} />;
}
