import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ verifyOperator: vi.fn(), key: vi.fn(), fetch: vi.fn() }));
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
vi.mock('@/shared/config/env.server', () => ({ ticketaApiKey: mocks.key }));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { GET } from './route';

const req = () => GET(new Request('http://x.test'));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  vi.stubGlobal('fetch', mocks.fetch);
});

test('토큰이 없으면 401', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(401, '로그인이 필요합니다'));
  expect((await req()).status).toBe(401);
});

test('API 키가 없으면 disabled', async () => {
  mocks.key.mockReturnValue(null);
  const res = await req();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ events: [], disabled: true });
  expect(mocks.fetch).not.toHaveBeenCalled();
});

test('키가 있으면 행사 목록을 돌려준다', async () => {
  mocks.key.mockReturnValue('k');
  mocks.fetch.mockResolvedValue(
    Response.json({
      data: [{ id: 'a', title: 'A', start_at: '2026-01-01T00:00:00Z' }],
      has_more: false,
    }),
  );
  expect(await (await req()).json()).toEqual({
    events: [{ id: 'a', title: 'A', startAt: '2026-01-01T00:00:00Z' }],
  });
});

test('티켓타코 오류는 502', async () => {
  mocks.key.mockReturnValue('k');
  mocks.fetch.mockResolvedValue(new Response('{}', { status: 500 }));
  expect((await req()).status).toBe(502);
});
