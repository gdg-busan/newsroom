import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  verifyOperator: vi.fn(),
  extractMeeting: vi.fn(),
  meeting: null as null | Record<string, unknown>,
  blockData: null as null | Record<string, unknown>,
}));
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
vi.mock('@/features/extract-meeting/api/extract-meeting.server', () => ({
  extractMeeting: mocks.extractMeeting,
}));
vi.mock('@/shared/lib/claude/usage-repo.server', () => ({ defaultClaudeCaller: () => ({}) }));
vi.mock('@/shared/lib/firebase/admin.server', () => ({
  adminDb: () => ({
    doc: () => ({ get: async () => ({ exists: !!mocks.meeting, data: () => mocks.meeting }) }),
    collection: () => ({
      orderBy: () => ({
        get: async () => ({
          docs: [
            {
              id: 'b1',
              data: () =>
                mocks.blockData ?? {
                  section: 'memo',
                  order: 1,
                  text: '회의 원문',
                  authorEmail: 'a@gdg.dev',
                  updatedAt: 0,
                  editingBy: null,
                  editingUntil: null,
                },
            },
          ],
        }),
      }),
    }),
  }),
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { BudgetExceededError, ClaudeRefusalError } from '@/shared/lib/claude/client.server';
import { POST } from './route';

const call = () =>
  POST(new Request('http://x.test', { method: 'POST' }), {
    params: Promise.resolve({ id: 'm1' }),
  });
const extraction = { decisions: ['d'], tasks: [], undecided: [], eventFieldProposals: [] };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  mocks.blockData = null;
  mocks.meeting = {
    eventId: 'e1',
    title: 't',
    heldAt: '2026-11-28T00:00:00.000Z',
    attendees: ['a@gdg.dev'],
    status: 'open',
  };
});

test('토큰이 없으면 401', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(401, '로그인이 필요합니다'));
  const res = await call();
  expect(res.status).toBe(401);
  expect(mocks.extractMeeting).not.toHaveBeenCalled();
});

test('정상 요청은 Extraction을 돌려준다', async () => {
  mocks.extractMeeting.mockResolvedValue(extraction);
  const res = await call();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual(extraction);
  expect(mocks.extractMeeting.mock.calls[0][1]).toMatchObject({
    attendees: [{ email: 'a@gdg.dev' }],
  });
});

test('없는 회의는 404', async () => {
  mocks.meeting = null;
  expect((await call()).status).toBe(404);
});

test('한도 초과는 429, 거부는 502이고 원문을 싣지 않는다', async () => {
  mocks.extractMeeting.mockRejectedValueOnce(new BudgetExceededError('회의 원문'));
  const over = await call();
  expect(over.status).toBe(429);
  expect(await over.json()).toEqual({ error: '이번 달 Claude 사용 한도에 도달했습니다' });
  mocks.extractMeeting.mockRejectedValueOnce(new ClaudeRefusalError('회의 원문'));
  const refused = await call();
  expect(refused.status).toBe(502);
  expect(JSON.stringify(await refused.json())).not.toContain('회의 원문');
});

test('손상된 블록도 구조화된 오류로 답한다', async () => {
  mocks.blockData = { section: 'bad' };
  const res = await call();
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: '회의를 정리하지 못했습니다' });
});
