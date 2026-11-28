import type { Metadata } from 'next';
import { CalendarPage } from '@/views/calendar';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Page() {
  return <CalendarPage />;
}
