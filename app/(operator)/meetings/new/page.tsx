import type { Metadata } from 'next';
import { MeetingNewPage } from '@/views/meeting-new';

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Page() {
  return <MeetingNewPage />;
}
