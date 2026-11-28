import type { Metadata } from 'next';
import { CalendarPage } from '@/views/calendar';

export const metadata: Metadata = {
  title: '발행 달력 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <CalendarPage />;
}
