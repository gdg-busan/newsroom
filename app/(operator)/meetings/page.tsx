import type { Metadata } from 'next';
import { MeetingsListPage } from '@/views/meetings-list';

export const metadata: Metadata = {
  title: '회의 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <MeetingsListPage />;
}
