import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { AuthGate } from '@/features/auth';
import { AppHeader } from '@/widgets/app-header';

export const metadata: Metadata = { title: 'GDG 부산 편집실' };

/**
 * 없는 주소의 화면 틀. `(operator)`처럼 본문을 로그인 확인 안에 두면 서버 렌더링에서 `notFound()`가
 * 소비되지 않아 상태 코드가 200이 된다. 본문(404 안내)은 데이터가 없으므로 로그인 확인 밖에 두고 머리글만 지킨다.
 */
export default function MissingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AuthGate fallback="header">
        <AppHeader />
      </AuthGate>
      <main className="px-4 py-10 sm:px-10">{children}</main>
    </>
  );
}
