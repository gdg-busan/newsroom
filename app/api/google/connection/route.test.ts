import { beforeEach, expect, test, vi } from 'vitest';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';

const mocks = vi.hoisted(() => ({
  verifyOperator: vi.fn(),
  fs: null as unknown,
  client: { clientId: 'cid-fake', clientSecret: 'cs-fake' } as null | Record<string, string>,
}));
vi.mock('@/features/auth/api/verify-operator.server', () => {
  class OperatorError extends Error {
    constructor(
      readonly status: 401 | 403,
      message: string,
    ) {
      super(message);
    }
  }
  return { OperatorError, verifyOperator: mocks.verifyOperator };
});
vi.mock('@/shared/lib/firebase/admin.server', () => ({
  adminDb: () => (mocks.fs as { db: unknown }).db,
}));

vi.mock('@/shared/config/env.server', () => ({ googleOAuthClient: () => mocks.client }));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { GET } from './route';

const get = () => GET(new Request('http://x.test/api/google/connection'));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  mocks.client = { clientId: 'cid-fake', clientSecret: 'cs-fake' };
  mocks.fs = fakeFirestore({
    'system/google': {
      refreshToken: 'rt-fake',
      accountEmail: 'contact@example.test',
      connectedAt: '2026-11-29T00:00:00.000Z',
      status: 'reauth',
    },
  });
});

test('운영진이 아니면 401/403을 그대로 돌려준다', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(401, '로그인이 필요합니다'));
  expect((await get()).status).toBe(401);
});

test('연결 상태만 돌려주고 토큰은 담지 않는다', async () => {
  const res = await get();
  expect(res.headers.get('Cache-Control')).toBe('no-store');
  const text = await res.text();
  expect(text).not.toContain('rt-fake');
  expect(JSON.parse(text)).toEqual({
    connected: true,
    accountEmail: 'contact@example.test',
    needsReauth: true,
    canReadSheets: false,
  });
});

test('연결이 없으면 connected false', async () => {
  mocks.fs = fakeFirestore({});
  expect(await (await get()).json()).toEqual({
    connected: false,
    accountEmail: null,
    needsReauth: false,
    canReadSheets: false,
  });
});

test('OAuth 클라이언트 환경 변수가 없으면 연결 문서가 있어도 connected false', async () => {
  mocks.client = null;
  expect(await (await get()).json()).toEqual({
    connected: false,
    accountEmail: null,
    needsReauth: false,
    canReadSheets: false,
  });
});
