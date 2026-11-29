import { GoogleApiError, type GoogleDeps, refreshAccessToken } from './oauth.server';

const EVENTS_URL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export type MeetingEventInput = {
  meetingId: string;
  title: string;
  eventTitle: string | null;
  heldAt: string;
  durationMinutes: number;
  attendees: string[];
  notesUrl: string;
};

/** Calendar 일정 id는 base32hex(a-v, 0-9)여야 한다. 회의 id를 hex로 바꿔 같은 회의는 같은 일정 id를 쓴다. */
export function calendarEventId(meetingId: string): string {
  return `mt${Buffer.from(meetingId).toString('hex')}`;
}

/** `heldAt`의 오프셋을 그대로 두고 분만 더한다(`2026-12-03T19:00:00+09:00` → `...T20:00:00+09:00`). */
function addMinutes(heldAt: string, minutes: number): string {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/.exec(heldAt);
  if (!m) throw new Error(`heldAt 형식이 올바르지 않습니다: ${heldAt}`);
  // 오프셋 없이 UTC로 읽어 벽시계 시각만 더하고, 오프셋은 그대로 붙인다.
  const end = new Date(`${m[1]}Z`);
  end.setUTCMinutes(end.getUTCMinutes() + minutes);
  return `${end.toISOString().slice(0, 19)}${m[2]}`;
}

export function buildCalendarEvent(input: MeetingEventInput) {
  return {
    id: calendarEventId(input.meetingId),
    summary: input.eventTitle ? `[${input.eventTitle}] ${input.title}` : input.title,
    description: `회의록: ${input.notesUrl}`,
    start: { dateTime: input.heldAt, timeZone: 'Asia/Seoul' },
    end: { dateTime: addMinutes(input.heldAt, input.durationMinutes), timeZone: 'Asia/Seoul' },
    attendees: input.attendees.map((email) => ({ email })),
    conferenceData: {
      createRequest: {
        requestId: input.meetingId,
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    },
  };
}

type CalendarEvent = { id?: string; htmlLink?: string; hangoutLink?: string };

function toResult(e: CalendarEvent, meetingId: string) {
  // id가 빠져도 회의로 정한 일정 id를 남겨 회의 삭제 때 취소할 수 있게 한다.
  return {
    eventId: e.id ?? calendarEventId(meetingId),
    htmlLink: e.htmlLink ?? '',
    meetUrl: e.hangoutLink ?? '',
  };
}

/** 일정을 만든다. 같은 회의로 다시 부르면(409) 이미 있는 일정을 읽어 돌려준다. */
export async function createMeetingEvent(
  deps: GoogleDeps,
  refreshToken: string,
  input: MeetingEventInput,
): Promise<{ eventId: string; htmlLink: string; meetUrl: string }> {
  const accessToken = await refreshAccessToken(deps, refreshToken);
  const headers = { authorization: `Bearer ${accessToken}` };
  const res = await deps.fetch(`${EVENTS_URL}?conferenceDataVersion=1&sendUpdates=all`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify(buildCalendarEvent(input)),
  });
  if (res.ok) return toResult(await res.json(), input.meetingId);
  if (res.status !== 409) throw new GoogleApiError(res.status);

  const existing = await deps.fetch(`${EVENTS_URL}/${calendarEventId(input.meetingId)}`, {
    headers,
  });
  if (!existing.ok) throw new GoogleApiError(existing.status);
  return toResult(await existing.json(), input.meetingId);
}

/** 일정을 취소하고 참석자에게 취소 메일을 보낸다. 이미 없는 일정(404·410)은 성공으로 본다. */
export async function cancelMeetingEvent(
  deps: GoogleDeps,
  refreshToken: string,
  eventId: string,
): Promise<void> {
  const accessToken = await refreshAccessToken(deps, refreshToken);
  const res = await deps.fetch(`${EVENTS_URL}/${encodeURIComponent(eventId)}?sendUpdates=all`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok && res.status !== 404 && res.status !== 410) throw new GoogleApiError(res.status);
}
