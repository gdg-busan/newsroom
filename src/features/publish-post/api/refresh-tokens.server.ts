import type { Firestore } from 'firebase-admin/firestore';
import type { MetaPlatform } from '@/shared/lib/meta';
import { MetaGraphError } from '@/shared/lib/meta/graph.server';
import {
  type MetaAccount,
  type MetaConnection,
  REFRESH_AFTER_MS,
  readMetaConnection,
  refreshMetaToken,
  replaceMetaAccountIf,
} from '@/shared/lib/meta/tokens.server';

export type RefreshDeps = {
  load(): Promise<MetaConnection>;
  /** 저장된 토큰이 `prevToken`일 때만 바꾼다. */
  replace(platform: MetaPlatform, prevToken: string, next: MetaAccount): Promise<boolean>;
  refresh(platform: 'threads', token: string): Promise<{ token: string; expiresInSec: number }>;
};

/**
 * 발급·갱신 후 24시간이 지난 토큰을 갱신한다. 실패하면 기존 토큰은 두고 `refreshFailedAt`만 남겨
 * 설정 화면이 경고하게 한다. 만료된 토큰은 갱신할 수 없으므로 실패로 본다.
 */
export async function refreshTokens(
  deps: RefreshDeps,
  now: Date,
): Promise<{ refreshed: number; failed: number }> {
  const connection = await deps.load();
  let refreshed = 0;
  let failed = 0;
  // Instagram 통합 로그인 토큰은 만료도 갱신도 없다. 갱신 대상은 Threads뿐이다.
  for (const platform of ['threads'] as const) {
    const account = connection[platform];
    if (!account?.expiresAt) continue;
    if (now.getTime() - Date.parse(account.refreshedAt) < REFRESH_AFTER_MS) continue;
    try {
      if (Date.parse(account.expiresAt) <= now.getTime()) throw new Error('expired');
      const next = await deps.refresh(platform, account.token);
      const replaced = await deps.replace(platform, account.token, {
        ...account,
        token: next.token,
        expiresAt: new Date(now.getTime() + next.expiresInSec * 1000).toISOString(),
        refreshedAt: now.toISOString(),
        refreshFailedAt: null,
      });
      // 그사이 다시 연결했으면 새 연결을 그대로 두고 세지 않는다.
      if (replaced) refreshed += 1;
    } catch (e) {
      // 오류 코드는 비밀값이 아니다. 없으면 Actions 로그로 원인(만료·앱 차단 등)을 구분할 수 없다.
      const codes =
        e instanceof MetaGraphError ? { status: e.status, code: e.code, subcode: e.subcode } : {};
      console.error(
        'meta token refresh failed',
        platform,
        e instanceof Error ? e.name : 'unknown',
        codes,
      );
      await deps.replace(platform, account.token, {
        ...account,
        refreshFailedAt: now.toISOString(),
      });
      failed += 1;
    }
  }
  return { refreshed, failed };
}

export function defaultRefreshDeps(db: Firestore): RefreshDeps {
  return {
    load: () => readMetaConnection(db),
    replace: (platform, prevToken, next) => replaceMetaAccountIf(db, platform, prevToken, next),
    refresh: (platform, token) => refreshMetaToken(platform, token, fetch),
  };
}
