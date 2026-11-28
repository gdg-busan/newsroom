'use client';

import { signOut } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useRef } from 'react';
import { getClientAuth } from '@/shared/lib/firebase';
import { useOperator } from '../model/use-operator';

/** 운영진이 아니면 `/login`으로 보낸다. 허용 목록 밖 계정은 로그아웃하고 안내 표시를 붙인다. */
export function AuthGate({ children }: { children: ReactNode }) {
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

  if (operator.status !== 'ok') return <p role="status">확인하는 중입니다</p>;
  return children;
}
