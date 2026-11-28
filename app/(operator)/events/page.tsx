import type { Metadata } from 'next';
import { EventsListPage } from '@/views/events-list';

export const metadata: Metadata = {
  title: '행사 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <EventsListPage />;
}
