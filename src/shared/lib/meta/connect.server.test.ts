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
      instagram: { token: 't', accountId: '17840000000000000' },
    }),
  ).rejects.toThrow(/계정 ID/);
  expect(saved).toEqual([]);
});

test('하나만 넣을 수 있다', async () => {
  const { deps, saved } = setup(fetchFor('gdg_busan'));
  await connectMeta(deps, { expectUsername: 'gdg_busan', threads: { token: 't' } });
  expect(saved.map(([p]) => p)).toEqual(['threads']);
});
