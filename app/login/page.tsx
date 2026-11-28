import type { Metadata } from 'next';
import { LoginPage } from '@/views/login';

export const metadata: Metadata = {
  title: '로그인 | GDG 부산 편집실',
  description: 'GDG 부산 운영진 전용 편집실입니다. 운영진 Google 계정으로 로그인합니다.',
  robots: { index: false, follow: false },
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const { denied } = await searchParams;
  return <LoginPage denied={denied === '1'} />;
}
