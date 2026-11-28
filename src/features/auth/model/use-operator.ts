'use client';

import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { auth, db } from '@/shared/lib/firebase';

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

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user?.email) return setState({ status: 'signedOut' });
      setState({ status: 'loading' });
      const email = user.email;
      const allowed = await getDoc(doc(db, 'config/settings'))
        .then((s) => (s.data()?.allowlist ?? []).includes(email))
        .catch(() => false);
      if (cancelled) return;
      setState(
        allowed
          ? { status: 'ok', email, getIdToken: () => user.getIdToken() }
          : { status: 'denied' },
      );
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  return state;
}
