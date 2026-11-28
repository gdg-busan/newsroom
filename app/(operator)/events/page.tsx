import type { Metadata } from 'next';
import { EventsListPage } from '@/views/events-list';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Page() {
  return <EventsListPage />;
}
