import { expect, test, vi } from 'vitest';
import type { MetaPlatform } from '@/shared/lib/meta';
import { MetaGraphError } from '@/shared/lib/meta/graph.server';
import type { MetaAccount, MetaConnection } from '@/shared/lib/meta/tokens.server';
import { type RefreshDeps, refreshTokens } from './refresh-tokens.server';

const NOW = new Date('2026-12-07T23:00:00Z');
const account = (o: Partial<MetaAccount> = {}): MetaAccount => ({
  userId: 'u',
  username: 'gdgbusan',
  token: 'old',
  expiresAt: '2027-01-01T00:00:00Z',
  refreshedAt: '2026-11-30T00:00:00Z',
  refreshFailedAt: null,
  ...o,
});

function setup(connection: MetaConnection, refresh: RefreshDeps['refresh']) {
  const saved: [MetaPlatform, string, MetaAccount][] = [];
  const deps: RefreshDeps = {
    load: async () => connection,
    replace: async (platform, prevToken, next) => {
      saved.push([platform, prevToken, next]);
      return true;
    },
    refresh,
  };
  return { deps, saved };
}

test('24시간이 지난 토큰을 갱신해 새 토큰과 만료 시각을 저장한다', async () => {
  const calls: [MetaPlatform, string][] = [];
  const t = setup(
    { instagram: account({ expiresAt: null }), threads: account({ token: 'th-old' }) },
    async (p, token) => {
      calls.push([p, token]);
      return { token: `${p}-new`, expiresInSec: 5_184_000 };
    },
  );
  expect(await refreshTokens(t.deps, NOW)).toEqual({ refreshed: 1, failed: 0 });
  // 만료 없는 Instagram은 건너뛴다.
  expect(calls).toEqual([['threads', 'th-old']]);
  expect(t.saved[0]).toEqual([
    'threads',
    'th-old',
    account({
      token: 'threads-new',
      expiresAt: '2027-02-05T23:00:00.000Z',
      refreshedAt: NOW.toISOString(),
    }),
  ]);
});

test('발급·갱신 후 24시간이 안 됐거나 연결이 없으면 건너뛴다', async () => {
  const t = setup(
    { instagram: null, threads: account({ refreshedAt: '2026-12-07T00:00:00Z' }) },
    async () => {
      throw new Error('호출되면 안 된다');
    },
  );
  expect(await refreshTokens(t.deps, NOW)).toEqual({ refreshed: 0, failed: 0 });
  expect(t.saved).toEqual([]);
});

test('갱신이 실패해도 기존 토큰은 지우지 않고 실패 시각만 남긴다', async () => {
  const t = setup({ instagram: null, threads: account() }, async () => {
    throw new Error('400');
  });
  expect(await refreshTokens(t.deps, NOW)).toEqual({ refreshed: 0, failed: 1 });
  expect(t.saved).toEqual([['threads', 'old', account({ refreshFailedAt: NOW.toISOString() })]]);
});

test('이미 만료된 토큰은 갱신할 수 없어 실패로 남긴다', async () => {
  const t = setup(
    { instagram: null, threads: account({ expiresAt: '2026-12-01T00:00:00Z' }) },
    async () => {
      throw new Error('호출되면 안 된다');
    },
  );
  expect(await refreshTokens(t.deps, NOW)).toEqual({ refreshed: 0, failed: 1 });
  expect(t.saved[0][2].token).toBe('old');
});

test('갱신 중에 운영진이 다시 연결해 저장하지 않았으면 갱신한 것으로 세지 않는다', async () => {
  const t = setup({ instagram: null, threads: account() }, async () => ({
    token: 'new',
    expiresInSec: 5_184_000,
  }));
  t.deps.replace = async () => false;
  expect(await refreshTokens(t.deps, NOW)).toEqual({ refreshed: 0, failed: 0 });
});

test('Graph 오류로 갱신에 실패하면 로그에 오류 코드를 남기고 토큰은 남기지 않는다', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const t = setup({ instagram: null, threads: account({ token: 'th-secret' }) }, async () => {
    throw new MetaGraphError(400, 200, 5258005);
  });
  expect(await refreshTokens(t.deps, NOW)).toEqual({ refreshed: 0, failed: 1 });
  expect(log).toHaveBeenCalledWith('meta token refresh failed', 'threads', 'MetaGraphError', {
    status: 400,
    code: 200,
    subcode: 5258005,
  });
  expect(JSON.stringify(log.mock.calls)).not.toContain('th-secret');
  log.mockRestore();
});
