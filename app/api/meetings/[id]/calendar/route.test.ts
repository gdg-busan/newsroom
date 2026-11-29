import { beforeEach, expect, test, vi } from 'vitest';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';
import { fakeGoogleFetch } from '@/shared/lib/google/fake-google.server';

const mocks = vi.hoisted(() => ({
  verifyOperator: vi.fn(),
  fs: null as unknown,
  base: 'https://app.test' as string | null,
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
  googleOAuthClient: () => ({ clientId: 'cid-fake', clientSecret: 'cs-fake' }),
  appBaseUrlOrNull: () => mocks.base,
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { POST } from './route';

const google = fakeGoogleFetch({
  'POST https://oauth2.googleapis.com/token': () => Response.json({ access_token: 'at-fake' }),
  'POST https://www.googleapis.com/calendar/v3/calendars/primary/events': () =>
    Response.json({
      id: 'ev1',
      htmlLink: 'https://cal.test/ev1',
      hangoutLink: 'https://meet.test/x',
    }),
});
const req = (id: string) =>
  POST(new Request(`http://x.test/api/meetings/${id}/calendar`, { method: 'POST' }), {
    params: Promise.resolve({ id }),
  });
const store = () => (mocks.fs as ReturnType<typeof fakeFirestore>).store;

beforeEach(() => {
  vi.resetAllMocks();
  google.calls.length = 0;
  vi.stubGlobal('fetch', google);
  mocks.base = 'https://app.test';
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  mocks.fs = fakeFirestore({
    'meetings/m1': {
      eventId: null,
      title: '준비 회의',
      heldAt: '2026-12-03T19:00:00+09:00',
      durationMinutes: 60,
      attendees: [],
      status: 'open',
    },
    'system/google': {
      refreshToken: 'rt-fake',
      accountEmail: 'contact@example.test',
      connectedAt: '2026-11-29T00:00:00.000Z',
      status: 'ok',
    },
  });
});

test('운영진이 아니면 403이고 Google을 부르지 않는다', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(403, '운영진 계정이 아닙니다'));
  expect((await req('m1')).status).toBe(403);
  expect(google.calls).toHaveLength(0);
});

test('없는 회의는 404', async () => {
  expect((await req('nope')).status).toBe(404);
});

test('성공하면 200과 created calendar', async () => {
  const res = await req('m1');
  expect(res.status).toBe(200);
  const created = {
    status: 'created',
    eventId: 'ev1',
    htmlLink: 'https://cal.test/ev1',
    meetUrl: 'https://meet.test/x',
  };
  expect(await res.json()).toEqual({ calendar: created });
  expect(store().get('meetings/m1')?.calendar).toEqual(created);
});

const description = () =>
  JSON.parse(google.calls.find((c) => c.url.endsWith('/events'))?.body ?? '{}').description;

test('회의록 링크는 APP_BASE_URL을 쓰고, 없으면 요청 주소를 쓴다', async () => {
  await req('m1');
  expect(description()).toBe('회의록: https://app.test/meetings/m1');
  google.calls.length = 0;
  mocks.base = null;
  delete store().get('meetings/m1')?.calendar;
  await req('m1');
  expect(description()).toBe('회의록: http://x.test/meetings/m1');
});
