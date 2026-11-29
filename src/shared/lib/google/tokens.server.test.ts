import type { Firestore } from 'firebase-admin/firestore';
import { expect, test } from 'vitest';
import {
  GOOGLE_DOC,
  type GoogleConnection,
  markGoogleReauth,
  readGoogleConnection,
  toGoogleStatus,
  writeGoogleConnection,
} from './tokens.server';

// `system/google` 한 문서만 다루는 메모리 Firestore. shared 계층은 features의 대역을 가져올 수 없다.
function fakeDb() {
  const store = new Map<string, Record<string, unknown>>();
  const ref = (path: string) => ({
    get: async () => ({ exists: store.has(path), data: () => store.get(path) }),
    set: async (d: Record<string, unknown>) => void store.set(path, d),
    update: async (d: Record<string, unknown>) =>
      void store.set(path, { ...store.get(path), ...d }),
  });
  type Ref = ReturnType<typeof ref>;
  const db = {
    doc: ref,
    runTransaction: <T>(fn: (tx: unknown) => Promise<T>) =>
      fn({
        get: (r: Ref) => r.get(),
        set: (r: Ref, d: Record<string, unknown>) => r.set(d),
        update: (r: Ref, d: Record<string, unknown>) => r.update(d),
      }),
  };
  return { db: db as unknown as Firestore, store };
}

const conn: GoogleConnection = {
  refreshToken: 'rt-fake',
  accountEmail: 'contact.gdgbusan@gmail.com',
  connectedAt: '2026-11-29T00:00:00.000Z',
  status: 'ok',
};

test('toGoogleStatus: 연결이 없으면 연결 안 됨', () => {
  expect(toGoogleStatus(null)).toEqual({
    connected: false,
    accountEmail: null,
    needsReauth: false,
  });
});

test('toGoogleStatus: reauth면 다시 연결 필요, 토큰은 담지 않는다', () => {
  const status = toGoogleStatus({ ...conn, status: 'reauth' });
  expect(status).toEqual({
    connected: true,
    accountEmail: 'contact.gdgbusan@gmail.com',
    needsReauth: true,
  });
  expect(status).not.toHaveProperty('refreshToken');
  expect(JSON.stringify(status)).not.toContain('rt-fake');
});

test('저장한 연결을 읽고, 없으면 null', async () => {
  const { db } = fakeDb();
  await expect(readGoogleConnection(db)).resolves.toBeNull();
  await writeGoogleConnection(db, conn);
  await expect(readGoogleConnection(db)).resolves.toEqual(conn);
});

test('markGoogleReauth는 저장된 토큰이 같을 때만 reauth로 바꾼다', async () => {
  const { db, store } = fakeDb();
  await writeGoogleConnection(db, conn);
  await markGoogleReauth(db, 'rt-old');
  expect(store.get(GOOGLE_DOC)?.status).toBe('ok');
  await markGoogleReauth(db, 'rt-fake');
  expect(store.get(GOOGLE_DOC)).toEqual({ ...conn, status: 'reauth' });
});

test('markGoogleReauth는 연결이 없으면 아무것도 만들지 않는다', async () => {
  const { db, store } = fakeDb();
  await markGoogleReauth(db, 'rt-fake');
  expect(store.has(GOOGLE_DOC)).toBe(false);
});
