import type { Metadata } from 'next';
import { MeetingPage } from '@/views/meeting';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <MeetingPage id={id} />;
}
