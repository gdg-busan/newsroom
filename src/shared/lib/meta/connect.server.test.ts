import { expect, test, vi } from 'vitest';
import { connectMeta } from './connect.server';

const NOW = new Date('2026-11-28T00:00:00Z');
const fetchFor = (username: string, id = '17840000000000000') =>
  vi.fn(async () => Response.json({ id, username }));
const setup = (fetch: typeof globalThis.fetch) => {
  const saved: [string, unknown][] = [];
  const deps = {
    fetch,
    now: NOW,
    save: async (platform: 'instagram' | 'threads', account: unknown) =>
      void saved.push([platform, account]),
  };
  return { deps, saved };
};

test('두 플랫폼을 확인해 저장한다. Instagram은 만료 없음, Threads는 60일 뒤', async () => {
  const { deps, saved } = setup(fetchFor('GDG_Busan'));
  const lines = await connectMeta(deps, {
    expectUsername: 'gdg_busan',
    projectId: 'p1',
    instagram: { token: ' ig-secret \n', accountId: '17840000000000000' },
    threads: { token: 'th-secret' },
  });
  expect(saved).toEqual([
    [
      'instagram',
      expect.objectContaining({ token: 'ig-secret', expiresAt: null, username: 'GDG_Busan' }),
    ],
    [
      'threads',
      expect.objectContaining({ token: 'th-secret', expiresAt: '2027-01-27T00:00:00.000Z' }),
    ],
  ]);
  expect(lines.join('\n')).not.toMatch(/secret/);
  expect(lines.join('\n')).toContain('instagram');
});

test('username이 다르면 아무것도 저장하지 않는다', async () => {
  const { deps, saved } = setup(fetchFor('someone_else'));
  await expect(
    connectMeta(deps, {
      expectUsername: 'gdg_busan',
      projectId: 'p1',
      instagram: { token: 't', accountId: '17840000000000000' },
      threads: { token: 't2' },
    }),
  ).rejects.toThrow(/gdg_busan/);
  expect(saved).toEqual([]);
});

test('Instagram 계정 ID가 응답과 다르면 저장하지 않는다', async () => {
  const { deps, saved } = setup(fetchFor('gdg_busan', '999'));
  await expect(
    connectMeta(deps, {
      expectUsername: 'gdg_busan',
      projectId: 'p1',
      instagram: { token: 't', accountId: '17840000000000000' },
    }),
  ).rejects.toThrow(/계정 ID/);
  expect(saved).toEqual([]);
});

test('하나만 넣을 수 있다', async () => {
  const { deps, saved } = setup(fetchFor('gdg_busan'));
  await connectMeta(deps, {
    expectUsername: 'gdg_busan',
    projectId: 'p1',
    threads: { token: 't' },
  });
  expect(saved.map(([p]) => p)).toEqual(['threads']);
});

test('프로젝트 id를 첫 줄에 보인다', async () => {
  const { deps } = setup(fetchFor('gdg_busan'));
  const lines = await connectMeta(deps, {
    expectUsername: 'gdg_busan',
    projectId: 'p1',
    threads: { token: 't' },
  });
  expect(lines[0]).toBe('프로젝트 p1');
});

test('에뮬레이터 호스트가 있으면 --emulator 없이는 호출도 저장도 하지 않는다', async () => {
  const fetch = fetchFor('gdg_busan');
  const { deps, saved } = setup(fetch);
  const input = {
    expectUsername: 'gdg_busan',
    projectId: 'p1',
    emulatorHost: 'localhost:8080',
    threads: { token: 't' },
  };
  await expect(connectMeta(deps, input)).rejects.toThrow(/--emulator/);
  expect(fetch).not.toHaveBeenCalled();
  expect(saved).toEqual([]);
  await connectMeta(deps, { ...input, allowEmulator: true });
  expect(saved).toHaveLength(1);
});

test('일부만 저장되고 실패하면 저장된 플랫폼과 실패한 플랫폼을 알린다', async () => {
  const { deps } = setup(fetchFor('gdg_busan'));
  deps.save = async (platform) => {
    if (platform === 'threads') throw new Error('boom secret');
  };
  const err = await connectMeta(deps, {
    expectUsername: 'gdg_busan',
    projectId: 'p1',
    instagram: { token: 't', accountId: '17840000000000000' },
    threads: { token: 't2' },
  }).catch((e) => e);
  expect(err.message).toBe(
    'instagram 저장됨, threads 저장 실패 — 다시 실행하면 threads만 넣으면 됩니다',
  );
});
