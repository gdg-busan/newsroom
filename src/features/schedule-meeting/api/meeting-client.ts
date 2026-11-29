'use client';

import type { MEETING_DURATIONS, MeetingCalendar } from '@/entities/meeting';
import { getIdTokenOrThrow } from '@/shared/lib/id-token';

export type CreateMeetingInput = {
  eventId: string | null;
  title: string;
  heldAt: string;
  durationMinutes: (typeof MEETING_DURATIONS)[number];
  attendees: string[];
  sendInvite: boolean;
};

async function post<T>(url: string, body: unknown, fallback: string): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${await getIdTokenOrThrow()}`,
      'content-type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error ?? fallback);
  return out;
}

/** 회의를 만들고, `sendInvite`면 Calendar 초대까지 보낸다. 초대 실패는 `calendar.reason`으로 온다. */
export function createMeetingRequest(
  input: CreateMeetingInput,
): Promise<{ id: string; calendar: MeetingCalendar | null }> {
  return post('/api/meetings', input, '회의를 만들지 못했습니다');
}

/** 초대 보내기·다시 보내기. */
export async function sendInviteRequest(id: string): Promise<MeetingCalendar> {
  const out = await post<{ calendar: MeetingCalendar }>(
    `/api/meetings/${id}/calendar`,
    undefined,
    '초대를 보내지 못했습니다',
  );
  return out.calendar;
}
