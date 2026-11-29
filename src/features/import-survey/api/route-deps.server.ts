import { googleOAuthClient } from '@/shared/config/env.server';
import { defaultClaudeCaller } from '@/shared/lib/claude/usage-repo.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

const GOOGLE_TIMEOUT_MS = 20_000;

/** 라우트가 쓰는 의존성. 운영진 확인은 라우트가 `verifyOperator`로 먼저 한다. */
export function surveyDeps() {
  const client = googleOAuthClient();
  return {
    db: adminDb(),
    caller: defaultClaudeCaller(),
    // Google 호출은 20초 안에 끝낸다. Claude 호출은 라우트 `maxDuration`(300초)이 상한이다.
    google: client
      ? {
          ...client,
          fetch: ((u, i) =>
            fetch(u, { ...i, signal: AbortSignal.timeout(GOOGLE_TIMEOUT_MS) })) as typeof fetch,
        }
      : null,
  };
}
