import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ verifyOperator: vi.fn(), buildOverview: vi.fn() }));
vi.mock('@/features/auth/api/verify-operator.server', async () => {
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
vi.mock('@/shared/lib/claude/usage-repo.server', () => ({ defaultClaudeCaller: () => ({}) }));
vi.mock('@/shared/lib/firebase/admin.server', () => ({ adminDb: () => ({}) }));
vi.mock('@/shared/config/env.server', () => ({ googleOAuthClient: () => null }));
vi.mock('@/features/import-survey/api/themes.server', async (orig) => ({
  ...(await orig<object>()),
  buildOverview: mocks.buildOverview,
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { POST } from './route';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
});

test('운영진이 아니면 403', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(403, '운영진 계정이 아닙니다'));
  expect((await POST(new Request('http://x.test', { method: 'POST' }))).status).toBe(403);
  expect(mocks.buildOverview).not.toHaveBeenCalled();
});

test('종합을 돌려준다', async () => {
  const overview = { items: [], topics: [], generatedAt: 'now' };
  mocks.buildOverview.mockResolvedValue(overview);
  const res = await POST(new Request('http://x.test', { method: 'POST' }));
  expect(await res.json()).toEqual({ overview });
});
