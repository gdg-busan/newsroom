import type { Metadata } from 'next';
import { SurveysPage } from '@/views/surveys';

export const metadata: Metadata = {
  title: '만족도 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <SurveysPage />;
}
