import type { Metadata } from 'next';
import { SettingsPage } from '@/views/settings';

export const metadata: Metadata = {
  title: '설정 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <SettingsPage />;
}
