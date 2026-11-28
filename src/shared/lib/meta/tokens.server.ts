import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { GRAPH, graphApi, graphRequest, stringField } from './graph.server';
import type { MetaConnectionStatus, MetaPlatform } from './model';

/** 서버 전용 문서. `firestore.rules`가 클라이언트 읽기·쓰기를 모두 막는다. */
export const META_DOC = 'system/meta';

/**
 * 대시보드에서 만든 장기 토큰은 60일짜리다. 연결할 때는 만료 시각을 알 수 없어 연결 시각 + 60일로 둔다
 * (설계자 판단). 첫 갱신에서 실제 `expires_in`으로 바로잡는다.
 */
export const TOKEN_LIFETIME_MS = 60 * 24 * 60 * 60 * 1000;
/** 발급·갱신 후 24시간이 지나야 갱신할 수 있다. */
export const REFRESH_AFTER_MS = 24 * 60 * 60 * 1000;

export const metaAccountSchema = z.object({
  userId: z.string(),
  username: z.string(),
  token: z.string(),
  /** `null`은 만료 없음(Instagram 통합 로그인 토큰). */
  expiresAt: z.string().nullable(),
  refreshedAt: z.string(),
  refreshFailedAt: z.string().nullable().default(null),
});
export type MetaAccount = z.infer<typeof metaAccountSchema>;

export const metaConnectionSchema = z.object({
  instagram: metaAccountSchema.nullable().default(null),
  threads: metaAccountSchema.nullable().default(null),
});
export type MetaConnection = z.infer<typeof metaConnectionSchema>;

/** 토큰을 빼고 화면에 보일 값만 남긴다. */
export function toConnectionStatus(c: MetaConnection): MetaConnectionStatus {
  const pick = (a: MetaAccount | null) =>
    a && {
      username: a.username,
      expiresAt: a.expiresAt,
      refreshedAt: a.refreshedAt,
      refreshFailedAt: a.refreshFailedAt,
    };
  return { instagram: pick(c.instagram), threads: pick(c.threads) };
}

export async function readMetaConnection(db: Firestore): Promise<MetaConnection> {
  return metaConnectionSchema.parse((await db.doc(META_DOC).get()).data() ?? {});
}

export async function writeMetaAccount(
  db: Firestore,
  platform: MetaPlatform,
  account: MetaAccount | null,
): Promise<void> {
  await db.doc(META_DOC).set({ [platform]: account }, { merge: true });
}

/**
 * 저장된 토큰이 `prevToken` 그대로일 때만 바꾼다. 갱신 중에 운영진이 다시 연결했으면 새 연결을 덮지 않는다.
 * 바꿨으면 `true`.
 */
export async function replaceMetaAccountIf(
  db: Firestore,
  platform: MetaPlatform,
  prevToken: string,
  next: MetaAccount,
): Promise<boolean> {
  const ref = db.doc(META_DOC);
  return db.runTransaction(async (tx) => {
    const current = metaConnectionSchema.parse((await tx.get(ref)).data() ?? {})[platform];
    if (current?.token !== prevToken) return false;
    tx.set(ref, { [platform]: next }, { merge: true });
    return true;
  });
}

/**
 * 토큰으로 계정 id와 이름을 조회한다. Instagram 통합 로그인 토큰은 `/me`가 비어 있어
 * 입력한 계정 id를 직접 조회한다. 토큰이 틀리면 `MetaGraphError`.
 */
export async function fetchMetaAccount(
  target: { platform: 'threads' } | { platform: 'instagram'; accountId: string },
  token: string,
  fetch: typeof globalThis.fetch,
): Promise<{ userId: string; username: string }> {
  const api = graphApi(target.platform, token, fetch);
  const me =
    target.platform === 'instagram'
      ? await api.get(`/${target.accountId}`, { fields: 'id,username' })
      : await api.get('/me', { fields: 'id,username' });
  return { userId: stringField(me, 'id'), username: stringField(me, 'username') };
}

/** 장기 토큰을 갱신한다(Threads만). 새 토큰과 남은 초(`expires_in`)를 돌려준다. */
export async function refreshMetaToken(
  platform: 'threads',
  token: string,
  fetch: typeof globalThis.fetch,
): Promise<{ token: string; expiresInSec: number }> {
  const res = await graphRequest(fetch, 'GET', `${GRAPH[platform].root}/refresh_access_token`, {
    grant_type: GRAPH[platform].refreshGrant,
    access_token: token,
  });
  const expiresInSec = Number(res.expires_in);
  if (!Number.isFinite(expiresInSec) || expiresInSec <= 0)
    throw new Error('refresh_access_token 응답에 expires_in이 없습니다');
  return { token: stringField(res, 'access_token'), expiresInSec };
}
