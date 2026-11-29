import { expect, test } from 'vitest';
import {
  buildCalendarEvent,
  calendarEventId,
  cancelMeetingEvent,
  createMeetingEvent,
} from './calendar.server';
import { fakeGoogleFetch } from './fake-google.server';
import { GoogleApiError } from './oauth.server';

const TOKEN = 'POST https://oauth2.googleapis.com/token';
const INSERT = 'POST https://www.googleapis.com/calendar/v3/calendars/primary/events';
const input = {
  meetingId: 'm1',
  title: '준비 회의',
  eventTitle: null,
  heldAt: '2026-12-03T19:00:00+09:00',
  durationMinutes: 60,
  attendees: ['a@gdg.dev'],
  notesUrl: 'https://example.test/meetings/m1',
};
const deps = (fetch: typeof globalThis.fetch) => ({
  fetch,
  clientId: 'cid-fake',
  clientSecret: 'cs-fake',
});
const token = () => Response.json({ access_token: 'at-fake' });

test('calendarEventId는 base32hex 범위이고 회의마다 다르다', () => {
  const id = calendarEventId('AbC123xyz');
  expect(id).toMatch(/^[a-v0-9]{5,1024}$/);
  expect(calendarEventId('AbC123xyy')).not.toBe(id);
});

test('buildCalendarEvent는 오프셋을 유지한 시작·끝을 만든다', () => {
  const e = buildCalendarEvent(input);
  expect(e.start).toEqual({ dateTime: '2026-12-03T19:00:00+09:00', timeZone: 'Asia/Seoul' });
  expect(e.end.dateTime).toBe('2026-12-03T20:00:00+09:00');
  expect(e.summary).toBe('준비 회의');
  expect(e.description).toBe('회의록: https://example.test/meetings/m1');
  expect(e.attendees).toEqual([{ email: 'a@gdg.dev' }]);
  expect(e.id).toBe(calendarEventId('m1'));
  expect(e.conferenceData.createRequest).toEqual({
    requestId: 'm1',
    conferenceSolutionKey: { type: 'hangoutsMeet' },
  });
  expect(buildCalendarEvent({ ...input, durationMinutes: 90 }).end.dateTime).toBe(
    '2026-12-03T20:30:00+09:00',
  );
  expect(buildCalendarEvent({ ...input, eventTitle: 'DevFest' }).summary).toBe(
    '[DevFest] 준비 회의',
  );
});

test('일정을 만들고 결과를 돌려준다', async () => {
  const fetch = fakeGoogleFetch({
    [TOKEN]: token,
    [INSERT]: () =>
      Response.json({ id: 'e1', htmlLink: 'https://cal/e1', hangoutLink: 'https://meet/x' }),
  });
  await expect(createMeetingEvent(deps(fetch), 'rt-fake', input)).resolves.toEqual({
    eventId: 'e1',
    htmlLink: 'https://cal/e1',
    meetUrl: 'https://meet/x',
  });
  const call = fetch.calls[1];
  expect(call.query).toEqual({ conferenceDataVersion: '1', sendUpdates: 'all' });
  expect(call.headers.authorization).toBe('Bearer at-fake');
  expect(JSON.parse(call.body).id).toBe(calendarEventId('m1'));
});

test('hangoutLink가 없으면 meetUrl은 빈 문자열', async () => {
  const fetch = fakeGoogleFetch({
    [TOKEN]: token,
    [INSERT]: () => Response.json({ id: 'e1', htmlLink: 'https://cal/e1' }),
  });
  expect((await createMeetingEvent(deps(fetch), 'rt-fake', input)).meetUrl).toBe('');
});

test('응답에 id가 없으면 회의로 정한 일정 id를 쓴다(삭제 때 취소할 수 있게)', async () => {
  const fetch = fakeGoogleFetch({
    [TOKEN]: token,
    [INSERT]: () => Response.json({ htmlLink: 'https://cal/e1' }),
  });
  expect((await createMeetingEvent(deps(fetch), 'rt-fake', input)).eventId).toBe(
    calendarEventId('m1'),
  );
});

test('409면 기존 일정을 읽어 돌려준다', async () => {
  const get = `GET https://www.googleapis.com/calendar/v3/calendars/primary/events/${calendarEventId('m1')}`;
  const fetch = fakeGoogleFetch({
    [TOKEN]: token,
    [INSERT]: () => Response.json({ error: 'dup' }, { status: 409 }),
    [get]: () =>
      Response.json({ id: 'e1', htmlLink: 'https://cal/e1', hangoutLink: 'https://meet/x' }),
  });
  await expect(createMeetingEvent(deps(fetch), 'rt-fake', input)).resolves.toEqual({
    eventId: 'e1',
    htmlLink: 'https://cal/e1',
    meetUrl: 'https://meet/x',
  });
  expect(fetch.calls[2].headers.authorization).toBe('Bearer at-fake');
});

test('409 뒤 조회 실패와 그 밖의 오류는 GoogleApiError이고 토큰이 없다', async () => {
  const fetch = fakeGoogleFetch({
    [TOKEN]: token,
    [INSERT]: () => Response.json({ error: 'at-fake leaked' }, { status: 500 }),
  });
  const err = await createMeetingEvent(deps(fetch), 'rt-fake', input).catch((e) => e);
  expect(err).toBeInstanceOf(GoogleApiError);
  expect(err.message).not.toContain('at-fake');

  const f2 = fakeGoogleFetch({
    [TOKEN]: token,
    [INSERT]: () => new Response('{}', { status: 409 }),
  });
  await expect(createMeetingEvent(deps(f2), 'rt-fake', input)).rejects.toBeInstanceOf(
    GoogleApiError,
  );
});

const EVENT = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${calendarEventId('m1')}`;
const cancelWith = (status: number) =>
  fakeGoogleFetch({
    [TOKEN]: token,
    [`DELETE ${EVENT}`]: () => new Response(null, { status }),
  });

test('cancelMeetingEvent는 sendUpdates=all로 일정을 지운다', async () => {
  const fetch = cancelWith(204);
  await expect(cancelMeetingEvent(deps(fetch), 'rt-fake', calendarEventId('m1'))).resolves.toBe(
    undefined,
  );
  const call = fetch.calls.find((c) => c.method === 'DELETE');
  expect(call?.query).toEqual({ sendUpdates: 'all' });
  expect(call?.headers.authorization).toBe('Bearer at-fake');
});

test('cancelMeetingEvent는 이미 없는 일정(404·410)을 성공으로 본다', async () => {
  for (const status of [404, 410]) {
    await expect(
      cancelMeetingEvent(deps(cancelWith(status)), 'rt-fake', calendarEventId('m1')),
    ).resolves.toBe(undefined);
  }
});

test('cancelMeetingEvent는 그 밖의 실패를 GoogleApiError로 던진다', async () => {
  await expect(
    cancelMeetingEvent(deps(cancelWith(500)), 'rt-fake', calendarEventId('m1')),
  ).rejects.toBeInstanceOf(GoogleApiError);
});
