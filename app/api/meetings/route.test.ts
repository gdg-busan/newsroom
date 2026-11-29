import { beforeEach, expect, test, vi } from 'vitest';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';
import { fakeGoogleFetch } from '@/shared/lib/google/fake-google.server';

const mocks = vi.hoisted(() => ({
  verifyOperator: vi.fn(),
  fs: null as unknown,
  client: { clientId: 'cid-fake', clientSecret: 'cs-fake' } as null | Record<string, string>,
  appBaseUrl: vi.fn(),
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
  adminDb: () => (mocks.fs as { db: unknown }).db,
}));
vi.mock('@/shared/config/env.server', () => ({
  googleOAuthClient: () => mocks.client,
  appBaseUrlOrNull: () => mocks.appBaseUrl(),
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { POST } from './route';

const google = fakeGoogleFetch({});
const req = (body: unknown) =>
  POST(
    new Request('http://x.test/api/meetings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
const store = () => (mocks.fs as ReturnType<typeof fakeFirestore>).store;
const meetings = () => [...store().keys()].filter((k) => k.startsWith('meetings/'));
const valid = {
  eventId: null,
  title: '  준비 회의  ',
  heldAt: '2026-12-03T19:00:00+09:00',
  durationMinutes: 60,
  attendees: [' A@gdg.dev '],
  sendInvite: false,
};

beforeEach(() => {
  vi.resetAllMocks();
  google.calls.length = 0;
  vi.stubGlobal('fetch', google);
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  mocks.appBaseUrl.mockReturnValue('https://app.test');
  mocks.fs = fakeFirestore({ 'config/settings': { allowlist: ['a@gdg.dev', 'b@gdg.dev'] } });
});

test('운영진이 아니면 403이고 회의를 만들지 않는다', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(403, '운영진 계정이 아닙니다'));
  const res = await req(valid);
  expect(res.status).toBe(403);
  expect(await res.json()).toEqual({ error: '운영진 계정이 아닙니다' });
  expect(meetings()).toHaveLength(0);
});

test('명단 밖 참석자는 400이고 회의를 만들지 않는다', async () => {
  const res = await req({ ...valid, attendees: ['a@gdg.dev', 'x@other.test'] });
  expect(res.status).toBe(400);
  expect((await res.json()).error).toEqual(expect.any(String));
  expect(meetings()).toHaveLength(0);
});

test('길이가 선택지 밖이거나 본문에 모르는 필드가 있으면 400', async () => {
  expect((await req({ ...valid, durationMinutes: 45 })).status).toBe(400);
  expect((await req({ ...valid, extra: 1 })).status).toBe(400);
  expect((await req({ ...valid, title: '   ' })).status).toBe(400);
  expect((await req({ ...valid, heldAt: '2026-12-03T19:00:00' })).status).toBe(400);
  expect(meetings()).toHaveLength(0);
});

test('sendInvite가 false면 201, calendar null이고 Google을 부르지 않는다', async () => {
  const res = await req(valid);
  expect(res.status).toBe(201);
  const { id, calendar } = await res.json();
  expect(calendar).toBeNull();
  expect(store().get(`meetings/${id}`)).toEqual({
    eventId: null,
    title: '준비 회의',
    heldAt: '2026-12-03T19:00:00+09:00',
    durationMinutes: 60,
    attendees: ['a@gdg.dev'],
    status: 'open',
  });
  expect(google.calls).toHaveLength(0);
});

test('sendInvite가 true인데 연결이 없으면 201, notConnected이고 회의는 남는다', async () => {
  const res = await req({ ...valid, sendInvite: true });
  expect(res.status).toBe(201);
  const { id, calendar } = await res.json();
  expect(calendar).toEqual({ status: 'failed', reason: 'notConnected' });
  expect(store().get(`meetings/${id}`)).toMatchObject({ title: '준비 회의', calendar });
  expect(google.calls).toHaveLength(0);
});

test('참석자 0명도 만들 수 있다', async () => {
  const res = await req({ ...valid, attendees: [] });
  expect(res.status).toBe(201);
  const { id } = await res.json();
  expect(store().get(`meetings/${id}`)?.attendees).toEqual([]);
});

test('초대 준비(APP_BASE_URL 읽기)가 실패해도 201, failed/error이고 회의는 남는다', async () => {
  mocks.appBaseUrl.mockImplementation(() => {
    throw new Error('APP_BASE_URL이 올바르지 않습니다');
  });
  const res = await req({ ...valid, sendInvite: true });
  expect(res.status).toBe(201);
  const { id, calendar } = await res.json();
  expect(calendar).toEqual({ status: 'failed', reason: 'error' });
  expect(store().get(`meetings/${id}`)).toMatchObject({ title: '준비 회의' });
});
