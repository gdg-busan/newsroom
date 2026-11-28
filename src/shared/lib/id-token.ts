import { getClientAuth } from '@/shared/lib/firebase';

/** 로그인한 사용자의 ID 토큰. 로그인이 풀렸으면 `Bearer undefined`를 보내지 않고 던진다. */
export async function getIdTokenOrThrow(): Promise<string> {
  const user = getClientAuth().currentUser;
  if (!user) throw new Error('로그인이 풀렸습니다. 새로고침 후 다시 로그인해 주세요');
  return user.getIdToken();
}
