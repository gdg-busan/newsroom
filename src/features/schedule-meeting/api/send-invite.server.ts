import type { Firestore } from 'firebase-admin/firestore';
import {
  DEFAULT_DURATION,
  type Meeting,
  type MeetingCalendar,
  meetingSchema,
} from '@/entities/meeting';
import { appBaseUrlOrNull, googleOAuthClient } from '@/shared/config/env.server';
import { createMeetingEvent } from '@/shared/lib/google/calendar.server';
import { GoogleReauthError } from '@/shared/lib/google/oauth.server';
import { markGoogleReauth, readGoogleConnection } from '@/shared/lib/google/tokens.server';

export class MeetingNotFoundError extends Error {
  constructor() {
    super('회의를 찾을 수 없습니다');
    this.name = 'MeetingNotFoundError';
  }
}

export type InviteDeps = {
  fetch: typeof fetch;
  client: { clientId: string; clientSecret: string } | null;
  /** 회의록 링크의 기준 주소. */
  appBaseUrl: string;
};

/** 라우트용 기본 값. `APP_BASE_URL`이 없으면 요청 주소의 origin으로 링크를 만든다. */
export function inviteDeps(req: Request): InviteDeps {
  return {
    fetch,
    client: googleOAuthClient(),
    appBaseUrl: appBaseUrlOrNull() ?? new URL(req.url).origin,
  };
}

const failed = (reason: 'notConnected' | 'reauth' | 'error'): MeetingCalendar => ({
  status: 'failed',
  reason,
});

async function invite(db: Firestore, deps: InviteDeps, m: Meeting): Promise<MeetingCalendar> {
  try {
    const conn = await readGoogleConnection(db);
    if (!conn || !deps.client) return failed('notConnected');
    if (conn.status === 'reauth') return failed('reauth');
    const eventTitle = m.eventId
      ? ((await db.doc(`events/${m.eventId}`).get()).data()?.title ?? null)
      : null;
    try {
      const out = await createMeetingEvent(
        { fetch: deps.fetch, ...deps.client },
        conn.refreshToken,
        {
          meetingId: m.id,
          title: m.title,
          eventTitle,
          heldAt: m.heldAt,
          durationMinutes: m.durationMinutes ?? DEFAULT_DURATION,
          attendees: m.attendees,
          notesUrl: `${deps.appBaseUrl}/meetings/${m.id}`,
        },
      );
      return { status: 'created', ...out };
    } catch (e) {
      if (!(e instanceof GoogleReauthError)) throw e;
      await markGoogleReauth(db, conn.refreshToken);
      return failed('reauth');
    }
  } catch (e) {
    console.error('Calendar 초대 실패', m.id, e instanceof Error ? e.name : 'unknown');
    return failed('error');
  }
}

/**
 * 회의의 Calendar 초대를 보내고 결과를 `meetings/{id}.calendar`에 쓴다. 이미 `created`면 다시 부르지 않는다.
 * Google 쪽 실패는 던지지 않고 `failed` 결과로 돌려준다.
 */
export async function sendMeetingInvite(
  db: Firestore,
  deps: InviteDeps,
  meetingId: string,
): Promise<MeetingCalendar> {
  const ref = db.doc(`meetings/${meetingId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new MeetingNotFoundError();
  const meeting = meetingSchema.parse({ ...snap.data(), id: meetingId });
  if (meeting.calendar?.status === 'created') return meeting.calendar;
  const calendar = await invite(db, deps, meeting);
  // 겹친 요청이 먼저 created를 썼으면 덮지 않는다. 그사이 회의가 지워졌으면 쓰지 않고 결과만 돌려준다.
  return db.runTransaction(async (tx) => {
    const now = await tx.get(ref);
    if (!now.exists) return calendar;
    const stored = meetingSchema.parse({ ...now.data(), id: meetingId }).calendar;
    if (stored?.status === 'created') return stored;
    tx.update(ref, { calendar });
    return calendar;
  });
}
