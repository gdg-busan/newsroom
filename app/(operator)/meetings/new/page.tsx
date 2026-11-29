import type { Metadata } from 'next';
import { MeetingNewPage } from '@/views/meeting-new';

export const metadata: Metadata = {
  title: '새 회의 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ eventId?: string | string[]; date?: string | string[] }>;
}) {
  const { eventId, date } = await searchParams;
  const first = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);
  return <MeetingNewPage eventId={first(eventId)} date={first(date)} />;
}
