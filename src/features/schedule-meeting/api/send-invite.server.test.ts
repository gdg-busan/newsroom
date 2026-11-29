import { expect, test } from 'vitest';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';
import { fakeGoogleFetch } from '@/shared/lib/google/fake-google.server';
import { MeetingNotFoundError, sendMeetingInvite } from './send-invite.server';

const TOKEN = 'POST https://oauth2.googleapis.com/token';
const INSERT = 'POST https://www.googleapis.com/calendar/v3/calendars/primary/events';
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
  durationMinutes: 60,
  attendees: ['a@gdg.dev'],
  status: 'open',
};
const client = { clientId: 'cid-fake', clientSecret: 'cs-fake' };
const okRoutes = {
  [TOKEN]: () => Response.json({ access_token: 'at-fake' }),
  [INSERT]: () =>
    Response.json({
      id: 'ev1',
      htmlLink: 'https://cal.test/ev1',
      hangoutLink: 'https://meet.test/x',
    }),
};
const setup = (docs: Record<string, Record<string, unknown>>, routes = okRoutes) => {
  const fs = fakeFirestore(docs);
  const fetch = fakeGoogleFetch(routes);
  const deps = { fetch, client, appBaseUrl: 'https://app.test' };
  return { ...fs, fetch, run: (id = 'm1') => sendMeetingInvite(fs.db as never, deps, id) };
};

test('연결 문서가 없으면 notConnected를 쓰고 Google을 부르지 않는다', async () => {
  const { run, store, fetch } = setup({ 'meetings/m1': MEETING });
  expect(await run()).toEqual({ status: 'failed', reason: 'notConnected' });
  expect(store.get('meetings/m1')?.calendar).toEqual({ status: 'failed', reason: 'notConnected' });
  expect(fetch.calls).toHaveLength(0);
});

test('OAuth 클라이언트가 없으면 notConnected', async () => {
  const fs = fakeFirestore({ 'meetings/m1': MEETING, 'system/google': CONN });
  const fetch = fakeGoogleFetch(okRoutes);
  const out = await sendMeetingInvite(
    fs.db as never,
    { fetch, client: null, appBaseUrl: 'https://app.test' },
    'm1',
  );
  expect(out).toEqual({ status: 'failed', reason: 'notConnected' });
  expect(fetch.calls).toHaveLength(0);
});

test('이미 created면 Google을 부르지 않고 같은 값을 돌려준다', async () => {
  const calendar = { status: 'created', eventId: 'ev0', htmlLink: 'h', meetUrl: 'm' };
  const { run, fetch } = setup({
    'meetings/m1': { ...MEETING, calendar },
    'system/google': CONN,
  });
  expect(await run()).toEqual(calendar);
  expect(fetch.calls).toHaveLength(0);
});

test('저장 상태가 reauth면 부르지 않고 reauth', async () => {
  const { run, fetch } = setup({
    'meetings/m1': MEETING,
    'system/google': { ...CONN, status: 'reauth' },
  });
  expect(await run()).toEqual({ status: 'failed', reason: 'reauth' });
  expect(fetch.calls).toHaveLength(0);
});

test('invalid_grant면 reauth를 쓰고 system/google도 reauth로 바꾼다', async () => {
  const { run, store } = setup({ 'meetings/m1': MEETING, 'system/google': CONN }, {
    [TOKEN]: () => Response.json({ error: 'invalid_grant' }, { status: 400 }),
  } as never);
  expect(await run()).toEqual({ status: 'failed', reason: 'reauth' });
  expect(store.get('meetings/m1')?.calendar).toEqual({ status: 'failed', reason: 'reauth' });
  expect(store.get('system/google')?.status).toBe('reauth');
});

test('Calendar 500이면 error', async () => {
  const { run, store } = setup(
    { 'meetings/m1': MEETING, 'system/google': CONN },
    { ...okRoutes, [INSERT]: () => new Response('boom', { status: 500 }) },
  );
  expect(await run()).toEqual({ status: 'failed', reason: 'error' });
  expect(store.get('meetings/m1')?.calendar).toEqual({ status: 'failed', reason: 'error' });
  expect(store.get('system/google')?.status).toBe('ok');
});

test('성공하면 created와 eventId·htmlLink·meetUrl을 저장한다', async () => {
  const { run, store, fetch } = setup({ 'meetings/m1': MEETING, 'system/google': CONN });
  const created = {
    status: 'created',
    eventId: 'ev1',
    htmlLink: 'https://cal.test/ev1',
    meetUrl: 'https://meet.test/x',
  };
  expect(await run()).toEqual(created);
  expect(store.get('meetings/m1')).toMatchObject({ ...MEETING, calendar: created });
  const body = JSON.parse(
    fetch.calls.find((c) => c.method === 'POST' && c.url.endsWith('/events'))?.body ?? '{}',
  );
  expect(body.summary).toBe('준비 회의');
  expect(body.description).toBe('회의록: https://app.test/meetings/m1');
});

test('행사가 있는 회의는 일정 제목이 [행사 제목] 회의 제목', async () => {
  const { run, fetch } = setup({
    'meetings/m1': { ...MEETING, eventId: 'e1' },
    'events/e1': { title: '데브페스트' },
    'system/google': CONN,
  });
  await run();
  const insert = fetch.calls.find((c) => c.method === 'POST' && c.url.endsWith('/events'));
  expect(JSON.parse(insert?.body ?? '{}').summary).toBe('[데브페스트] 준비 회의');
});

test('저장한 길이가 없으면 60분으로 본다', async () => {
  const { durationMinutes: _d, ...noDuration } = MEETING;
  const { run, fetch } = setup({ 'meetings/m1': noDuration, 'system/google': CONN });
  await run();
  const insert = fetch.calls.find((c) => c.method === 'POST' && c.url.endsWith('/events'));
  expect(JSON.parse(insert?.body ?? '{}').end.dateTime).toBe('2026-12-03T20:00:00+09:00');
});

test('회의가 없으면 MeetingNotFoundError', async () => {
  const { run } = setup({});
  await expect(run('nope')).rejects.toBeInstanceOf(MeetingNotFoundError);
});
