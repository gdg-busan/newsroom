import { expect, test, vi } from 'vitest';

const auth = vi.hoisted(() => ({
  currentUser: null as null | { getIdToken: () => Promise<string> },
}));
vi.mock('@/shared/lib/firebase', () => ({ getClientAuth: () => auth }));

import { getIdTokenOrThrow } from './id-token';

test('로그인한 사용자가 없으면 토큰 대신 안내 오류를 던진다', async () => {
  auth.currentUser = null;
  await expect(getIdTokenOrThrow()).rejects.toThrow('로그인이 풀렸습니다');
  auth.currentUser = { getIdToken: async () => 'tok' };
  await expect(getIdTokenOrThrow()).resolves.toBe('tok');
});
