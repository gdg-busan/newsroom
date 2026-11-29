import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AuthGate } from '@/features/auth';
import { AppHeader } from '@/widgets/app-header';

// 화면이 제목을 정하지 않았을 때(오류 화면 등)의 기본 제목이다(WCAG 2.4.2).
export const metadata: Metadata = { title: 'GDG 부산 편집실' };

export default function OperatorLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <div className="flex min-h-screen flex-col bg-paper">
        <AppHeader />
        <main className="flex-1 px-4 py-8 sm:px-10">{children}</main>
      </div>
    </AuthGate>
  );
}
