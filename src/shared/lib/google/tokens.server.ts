import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import type { GoogleConnectionStatus } from './model';

export const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';

/** 서버 전용 문서. `firestore.rules`가 클라이언트 읽기·쓰기를 모두 막는다. */
export const GOOGLE_DOC = 'system/google';

export const googleConnectionSchema = z.object({
  refreshToken: z.string(),
  accountEmail: z.string(),
  connectedAt: z.string(),
  /** `reauth`는 refresh token이 철회돼(`invalid_grant`) 연결 스크립트를 다시 돌려야 하는 상태. */
  status: z.enum(['ok', 'reauth']),
  /** 동의한 권한(공백 구분). 시트 권한을 더하기 전에 저장한 문서는 빈 값이다. */
  scopes: z.string().default(''),
});
export type GoogleConnection = z.infer<typeof googleConnectionSchema>;

export async function readGoogleConnection(db: Firestore): Promise<GoogleConnection | null> {
  const data = (await db.doc(GOOGLE_DOC).get()).data();
  return data ? googleConnectionSchema.parse(data) : null;
}

export async function writeGoogleConnection(db: Firestore, c: GoogleConnection): Promise<void> {
  await db.doc(GOOGLE_DOC).set(c);
}

/**
 * 저장된 토큰이 `refreshToken` 그대로일 때만 `reauth`로 바꾼다. 실패한 호출 사이에 다시 연결했으면
 * 새 연결을 덮지 않는다.
 */
export async function markGoogleReauth(db: Firestore, refreshToken: string): Promise<void> {
  const ref = db.doc(GOOGLE_DOC);
  await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if (data?.refreshToken !== refreshToken) return;
    tx.update(ref, { status: 'reauth' });
  });
}

/** 토큰을 빼고 화면에 보일 값만 남긴다. */
export function toGoogleStatus(c: GoogleConnection | null): GoogleConnectionStatus {
  return {
    connected: !!c,
    accountEmail: c?.accountEmail ?? null,
    needsReauth: c?.status === 'reauth',
    canReadSheets: !!c && c.status === 'ok' && c.scopes.split(' ').includes(SHEETS_SCOPE),
  };
}
