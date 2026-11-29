'use client';

import { signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useRef } from 'react';
import { getClientAuth } from '@/shared/lib/firebase';
import { Skeleton } from '@/shared/ui/skeleton';
import { useOperator } from '../model/use-operator';

/**
 * 운영진이 아니면 `/login`으로 보낸다. 허용 목록 밖 계정은 로그아웃하고 안내 표시를 붙인다.
 * 확인하는 동안에도 머리글과 `main`을 그려 화면 틀이 흔들리지 않게 한다.
 * `fallback="header"`는 머리글만 지킬 때 쓴다. 확인하는 동안 머리글 자리만 그리고 `main`은 부모가 둔다.
 */
export function AuthGate({
  children,
  fallback = 'page',
}: {
  children: ReactNode;
  fallback?: 'page' | 'header';
}) {
  const operator = useOperator();
  const router = useRouter();
  const wasDenied = useRef(false);

  // 거부 → 로그아웃 → signedOut 순으로 상태가 바뀌므로 이동은 signedOut 한 곳에서만 정한다.
  useEffect(() => {
    if (operator.status === 'denied') {
      wasDenied.current = true;
      signOut(getClientAuth());
    }
    if (operator.status === 'signedOut') {
      router.replace(wasDenied.current ? '/login?denied=1' : '/login');
    }
  }, [operator.status, router]);

  if (operator.status !== 'ok') {
    return (
      <>
        <header className="border-b border-line px-4 sm:px-10">
          <div className="flex h-16 items-center">
            <p className="font-serif text-[22px] font-bold tracking-[-0.02em]">GDG 부산 편집실</p>
          </div>
          <div className="h-[41px]" />
        </header>
        {fallback === 'page' && (
          <main className="px-4 py-10 sm:px-10">
            <Skeleton lines={5} className="max-w-3xl" label="로그인 상태를 확인하는 중입니다" />
          </main>
        )}
      </>
    );
  }
  return children;
}
