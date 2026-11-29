import { expect, test } from 'vitest';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';
import { fakeGoogleFetch } from '@/shared/lib/google/fake-google.server';
import { deleteMeeting } from './delete-meeting.server';

const TOKEN = 'POST https://oauth2.googleapis.com/token';
const CANCEL = 'DELETE https://www.googleapis.com/calendar/v3/calendars/primary/events/ev1';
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
  attendees: ['a@gdg.dev'],
  status: 'open',
};
const CREATED = { status: 'created', eventId: 'ev1', htmlLink: 'h', meetUrl: 'm' };
const client = { clientId: 'cid-fake', clientSecret: 'cs-fake' };
const okRoutes = {
  [TOKEN]: () => Response.json({ access_token: 'at-fake' }),
  [CANCEL]: () => new Response(null, { status: 204 }),
};
const setup = (meeting: Record<string, unknown> | null, extra = {}, routes = okRoutes) => {
  const fs = fakeFirestore({
    ...(meeting && { 'meetings/m1': meeting }),
    'meetings/m1/blocks/b1': { section: 'agenda', text: '안건' },
    'meetings/m1/blocks/b2': { section: 'notes', text: '메모' },
    'meetings/m2/blocks/b3': { section: 'agenda', text: '다른 회의' },
    'tasks/t1': { meetingId: 'm1', title: '할 일' },
    ...extra,
  });
  const fetch = fakeGoogleFetch(routes);
  return { ...fs, fetch, run: () => deleteMeeting(fs.db as never, { fetch, client }, 'm1') };
};
const meetingGone = (store: Map<string, unknown>) =>
  !store.has('meetings/m1') &&
  !store.has('meetings/m1/blocks/b1') &&
  !store.has('meetings/m1/blocks/b2');

test('초대가 없는 회의는 Google을 부르지 않고 회의와 blocks만 지운다', async () => {
  const { run, store, fetch } = setup(MEETING, { 'system/google': CONN });
  expect(await run()).toBe('deleted');
  expect(fetch.calls).toHaveLength(0);
  expect(meetingGone(store)).toBe(true);
  expect(store.has('meetings/m2/blocks/b3')).toBe(true);
  expect(store.has('tasks/t1')).toBe(true);
});

test('일정이 있으면 취소한 뒤 지운다', async () => {
  const { run, store, fetch } = setup({ ...MEETING, calendar: CREATED }, { 'system/google': CONN });
  expect(await run()).toBe('deleted');
  expect(fetch.calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
  expect(meetingGone(store)).toBe(true);
});

test('초대가 실패한 회의(failed)는 취소할 일정이 없어 그냥 지운다', async () => {
  const { run, store, fetch } = setup({
    ...MEETING,
    calendar: { status: 'failed', reason: 'error' },
  });
  expect(await run()).toBe('deleted');
  expect(fetch.calls).toHaveLength(0);
  expect(meetingGone(store)).toBe(true);
});

test('일정이 있는데 연결이 없으면 notConnected로 막고 회의를 남긴다', async () => {
  const { run, store, fetch } = setup({ ...MEETING, calendar: CREATED });
  expect(await run()).toEqual({ blocked: 'notConnected' });
  expect(fetch.calls).toHaveLength(0);
  expect(store.has('meetings/m1')).toBe(true);
  expect(store.has('meetings/m1/blocks/b1')).toBe(true);
});

test('저장 상태가 reauth면 부르지 않고 reauth로 막는다', async () => {
  const { run, store, fetch } = setup(
    { ...MEETING, calendar: CREATED },
    { 'system/google': { ...CONN, status: 'reauth' } },
  );
  expect(await run()).toEqual({ blocked: 'reauth' });
  expect(fetch.calls).toHaveLength(0);
  expect(store.has('meetings/m1')).toBe(true);
});

test('invalid_grant면 reauth로 막고 system/google을 reauth로 바꾼다', async () => {
  const { run, store } = setup({ ...MEETING, calendar: CREATED }, { 'system/google': CONN }, {
    [TOKEN]: () => Response.json({ error: 'invalid_grant' }, { status: 400 }),
  } as never);
  expect(await run()).toEqual({ blocked: 'reauth' });
  expect(store.get('system/google')?.status).toBe('reauth');
  expect(store.has('meetings/m1')).toBe(true);
  expect(store.has('meetings/m1/blocks/b1')).toBe(true);
});

test('Google 오류면 error로 막고 회의를 남긴다', async () => {
  const { run, store } = setup(
    { ...MEETING, calendar: CREATED },
    { 'system/google': CONN },
    {
      ...okRoutes,
      [CANCEL]: () => new Response(null, { status: 500 }),
    },
  );
  expect(await run()).toEqual({ blocked: 'error' });
  expect(store.has('meetings/m1')).toBe(true);
});

test('없는 회의는 notFound', async () => {
  const { run, fetch } = setup(null);
  expect(await run()).toBe('notFound');
  expect(fetch.calls).toHaveLength(0);
});
