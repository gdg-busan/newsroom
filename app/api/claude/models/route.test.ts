import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  verifyOperator: vi.fn(),
  listModels: vi.fn(),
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
vi.mock('@/shared/lib/firebase/admin.server', () => ({ adminDb: () => ({}) }));
vi.mock('@/shared/lib/claude/client.server', () => ({ createAnthropic: () => ({}) }));
vi.mock('@/shared/lib/claude/models.server', () => ({ listModels: mocks.listModels }));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import * as route from './route';

const req = () =>
  new Request('http://x.test/api/claude/models', { headers: { authorization: 'Bearer id' } });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
});

test('운영진에게 모델 목록을 준다', async () => {
  const list = {
    models: [{ id: 'claude-opus-5-5' }],
    fetchedAt: '2026-11-29T00:00:00Z',
    stale: false,
  };
  mocks.listModels.mockResolvedValue(list);
  const res = await route.GET(req());
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(await res.json()).toEqual(list);
  // 클라이언트는 갱신이 필요할 때만 만든다.
  expect(mocks.listModels.mock.calls[0][0].anthropic).toBeTypeOf('function');
});

test.each([401, 403] as const)('인증 실패(%i)면 목록을 읽지 않는다', async (status) => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(status, '거부'));
  const res = await route.GET(req());
  expect(res.status).toBe(status);
  expect(mocks.listModels).not.toHaveBeenCalled();
});

test('목록을 읽지 못하면 500과 안내를 준다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  mocks.listModels.mockRejectedValue(new Error('db down'));
  const res = await route.GET(req());
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: '모델 목록을 불러오지 못했습니다' });
});

test('조회만 열려 있다', () => {
  expect(Object.keys(route).sort()).toEqual(['GET']);
});
