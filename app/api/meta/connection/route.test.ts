import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  verifyOperator: vi.fn(),
  doc: {} as Record<string, unknown>,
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
  adminDb: () => ({
    doc: () => ({ get: async () => ({ data: () => structuredClone(mocks.doc) }) }),
  }),
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import * as route from './route';

const stored = {
  userId: 'ig1',
  username: 'gdgbusan',
  token: 'secret-token',
  expiresAt: '2027-01-01T00:00:00.000Z',
  refreshedAt: '2026-11-01T00:00:00.000Z',
  refreshFailedAt: null,
};
const authedRequest = (path: string, init?: RequestInit) =>
  new Request(`http://x.test${path}`, { ...init, headers: { authorization: 'Bearer id' } });

beforeEach(() => {
  vi.resetAllMocks();
  for (const k of Object.keys(mocks.doc)) delete mocks.doc[k];
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
});

test('토큰은 응답에 담기지 않는다', async () => {
  Object.assign(mocks.doc, { instagram: stored, threads: null });
  const res = await route.GET(authedRequest('/api/meta/connection'));
  expect(res.headers.get('cache-control')).toBe('no-store');
  const body = await res.json();
  expect(JSON.stringify(body)).not.toContain('token');
  expect(body).toEqual({
    instagram: {
      username: 'gdgbusan',
      expiresAt: stored.expiresAt,
      refreshedAt: stored.refreshedAt,
      refreshFailedAt: null,
    },
    threads: null,
  });
});

test('운영진이 아니면 거부한다', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(403, '운영진 계정이 아닙니다'));
  expect((await route.GET(authedRequest('/api/meta/connection'))).status).toBe(403);
});

test('조회만 열려 있다. POST·DELETE는 내보내지 않아 Next가 405로 답한다', () => {
  expect(Object.keys(route).sort()).toEqual(['GET']);
});
