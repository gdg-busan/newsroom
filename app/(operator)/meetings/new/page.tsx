import type { Metadata } from 'next';
import { MeetingNewPage } from '@/views/meeting-new';

export const metadata: Metadata = {
  title: '새 회의 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <MeetingNewPage />;
}
