'use client';

import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import { getClientAuth, getDb } from '@/shared/lib/firebase';

export type OperatorState =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'denied' }
  | { status: 'ok'; email: string; getIdToken(): Promise<string> };

/**
 * 로그인 상태와 운영진 여부. 허용 목록은 규칙상 운영진만 읽을 수 있으므로
 * `config/settings` 읽기가 거부되거나 목록에 없으면 `denied`다.
 */
export function useOperator(): OperatorState {
  const [state, setState] = useState<OperatorState>({ status: 'loading' });
  const latestEvent = useRef(0);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(getClientAuth(), async (user) => {
      const event = ++latestEvent.current;
      if (!user?.email) return setState({ status: 'signedOut' });
      setState({ status: 'loading' });
      const email = user.email;
      const allowed = await getDoc(doc(getDb(), 'config/settings'))
        .then((s) => (s.data()?.allowlist ?? []).includes(email))
        .catch(() => false);
      // 더 새로운 인증 이벤트가 있으면 이 조회 결과는 버린다.
      if (event !== latestEvent.current) return;
      setState(
        allowed
          ? { status: 'ok', email, getIdToken: () => user.getIdToken() }
          : { status: 'denied' },
      );
    });
    return () => {
      latestEvent.current++;
      unsubscribe();
    };
  }, []);

  return state;
}
