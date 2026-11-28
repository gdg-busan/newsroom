'use client';

import { signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect } from 'react';
import { auth } from '@/shared/lib/firebase';
import { useOperator } from '../model/use-operator';

/** 운영진이 아니면 `/login`으로 보낸다. 허용 목록 밖 계정은 로그아웃하고 안내 표시를 붙인다. */
export function AuthGate({ children }: { children: ReactNode }) {
  const operator = useOperator();
  const router = useRouter();

  useEffect(() => {
    if (operator.status === 'signedOut') router.replace('/login');
    if (operator.status === 'denied') {
      signOut(auth).finally(() => router.replace('/login?denied=1'));
    }
  }, [operator.status, router]);

  if (operator.status !== 'ok') return <p role="status">확인하는 중입니다</p>;
  return children;
}
