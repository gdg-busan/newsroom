import { expect, test } from 'vitest';
import { meetingCalendarSchema, meetingSchema } from './schema';

const base = {
  id: 'm1',
  eventId: null,
  title: '준비 회의',
  heldAt: '2026-12-03T19:00:00+09:00',
  attendees: [],
  status: 'open',
};

test('durationMinutes·calendar 없는 기존 회의 문서가 파싱된다', () => {
  expect(meetingSchema.parse(base)).toEqual(base);
});

test('calendar 실패 상태가 파싱된다', () => {
  expect(meetingCalendarSchema.parse({ status: 'failed', reason: 'reauth' })).toEqual({
    status: 'failed',
    reason: 'reauth',
  });
  expect(
    meetingSchema.parse({
      ...base,
      durationMinutes: 90,
      calendar: { status: 'failed', reason: 'error' },
    }).calendar,
  ).toEqual({ status: 'failed', reason: 'error' });
});
