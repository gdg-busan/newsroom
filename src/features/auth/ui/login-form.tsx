'use client';

import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { getClientAuth } from '@/shared/lib/firebase';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';

export function LoginForm({ denied }: { denied: boolean }) {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  async function signIn() {
    setFailed(false);
    try {
      await signInWithPopup(getClientAuth(), new GoogleAuthProvider());
      router.replace('/events');
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="grid gap-3">
      {denied && <ErrorText role="alert">운영진 계정으로 로그인해 주세요</ErrorText>}
      {failed && <ErrorText role="alert">로그인하지 못했습니다. 다시 시도해 주세요</ErrorText>}
      <Button type="button" onClick={signIn} className="w-full">
        Google 계정으로 로그인
      </Button>
    </div>
  );
}
