import type { Metadata } from 'next';
import { SettingsPage } from '@/views/settings';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Page() {
  return <SettingsPage />;
}
