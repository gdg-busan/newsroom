import { beforeEach, expect, test, vi } from 'vitest';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';
import { fakeGoogleFetch } from '@/shared/lib/google/fake-google.server';

const mocks = vi.hoisted(() => ({ verifyOperator: vi.fn(), fs: null as unknown }));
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
vi.mock('@/shared/config/env.server', () => ({
  googleOAuthClient: () => ({ clientId: 'cid-fake', clientSecret: 'cs-fake' }),
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { DELETE } from './route';

const TOKEN = 'POST https://oauth2.googleapis.com/token';
const CANCEL = 'DELETE https://www.googleapis.com/calendar/v3/calendars/primary/events/ev1';
const routes: Record<string, () => Response> = {};
const google = fakeGoogleFetch(routes);
const CONN = {
  refreshToken: 'rt-fake',
  accountEmail: 'contact@example.test',
  connectedAt: '2026-11-29T00:00:00.000Z',
  status: 'ok',
};
const MEETING = {
  eventId: null,
  title: '준비 회의',
  heldAt: '2026-12-03T19:00:00+09:00',
  attendees: [],
  status: 'open',
  calendar: { status: 'created', eventId: 'ev1', htmlLink: 'h', meetUrl: 'm' },
};
const req = (id: string) =>
  DELETE(new Request(`http://x.test/api/meetings/${id}`, { method: 'DELETE' }), {
    params: Promise.resolve({ id }),
  });
const store = () => (mocks.fs as ReturnType<typeof fakeFirestore>).store;

beforeEach(() => {
  vi.resetAllMocks();
  google.calls.length = 0;
  Object.assign(routes, {
    [TOKEN]: () => Response.json({ access_token: 'at-fake' }),
    [CANCEL]: () => new Response(null, { status: 204 }),
  });
  vi.stubGlobal('fetch', google);
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  mocks.fs = fakeFirestore({ 'meetings/m1': MEETING, 'system/google': CONN });
});

test('운영진이 아니면 403이고 지우지 않는다', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(403, '운영진 계정이 아닙니다'));
  expect((await req('m1')).status).toBe(403);
  expect(google.calls).toHaveLength(0);
  expect(store().has('meetings/m1')).toBe(true);
});

test('없는 회의는 404', async () => {
  expect((await req('nope')).status).toBe(404);
});

test('일정을 취소하고 지우면 200', async () => {
  const res = await req('m1');
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ deleted: true });
  expect(store().has('meetings/m1')).toBe(false);
});

test.each([
  [
    'notConnected',
    () => store().delete('system/google'),
    'Google Calendar가 연결되지 않아 캘린더 일정을 취소할 수 없습니다. 회의를 삭제하지 않았습니다.',
  ],
  [
    'reauth',
    () => {
      routes[TOKEN] = () => Response.json({ error: 'invalid_grant' }, { status: 400 });
    },
    'Google Calendar 연결이 끊겨 캘린더 일정을 취소할 수 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.',
  ],
  [
    'error',
    () => {
      routes[CANCEL] = () => new Response(null, { status: 500 });
    },
    '캘린더 일정을 취소하지 못해 회의를 삭제하지 않았습니다. 잠시 뒤 다시 시도해 주세요.',
  ],
])('취소가 막히면(%s) 409와 이유 문구, 회의는 남는다', async (reason, arrange, error) => {
  arrange();
  const res = await req('m1');
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error, reason });
  expect(store().has('meetings/m1')).toBe(true);
});
