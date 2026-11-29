import type { Metadata } from 'next';
import { TodayPage } from '@/views/today';

export const metadata: Metadata = {
  title: '오늘 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <TodayPage />;
}
