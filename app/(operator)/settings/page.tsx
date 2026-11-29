import type { Metadata } from 'next';
import { SETTINGS_SECTIONS, SettingsPage } from '@/views/settings';

export const metadata: Metadata = {
  title: '설정 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const q = await searchParams;
  const section = SETTINGS_SECTIONS.find(([id]) => id === one(q.section))?.[0] ?? 'team';
  return <SettingsPage section={section} />;
}
