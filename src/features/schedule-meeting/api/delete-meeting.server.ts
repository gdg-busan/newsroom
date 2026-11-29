import type { Firestore } from 'firebase-admin/firestore';
import { meetingSchema } from '@/entities/meeting';
import { cancelMeetingEvent } from '@/shared/lib/google/calendar.server';
import { GoogleReauthError } from '@/shared/lib/google/oauth.server';
import { markGoogleReauth, readGoogleConnection } from '@/shared/lib/google/tokens.server';

export type DeleteBlocked = 'notConnected' | 'reauth' | 'error';
export type DeleteMeetingDeps = {
  fetch: typeof fetch;
  client: { clientId: string; clientSecret: string } | null;
};

async function cancel(
  db: Firestore,
  deps: DeleteMeetingDeps,
  meetingId: string,
  eventId: string,
): Promise<DeleteBlocked | null> {
  try {
    const conn = await readGoogleConnection(db);
    if (!conn || !deps.client) return 'notConnected';
    if (conn.status === 'reauth') return 'reauth';
    try {
      await cancelMeetingEvent({ fetch: deps.fetch, ...deps.client }, conn.refreshToken, eventId);
      return null;
    } catch (e) {
      if (!(e instanceof GoogleReauthError)) throw e;
      await markGoogleReauth(db, conn.refreshToken);
      return 'reauth';
    }
  } catch (e) {
    console.error('Calendar 일정 취소 실패', meetingId, e instanceof Error ? e.name : 'unknown');
    return 'error';
  }
}

/**
 * 회의를 지운다. Calendar 일정이 있으면 먼저 취소하고(참석자에게 취소 메일), 취소하지 못하면 지우지 않는다.
 * `blocks`를 먼저 지우고 회의 문서를 마지막에 지워, 중간에 실패해도 회의가 남아 다시 시도할 수 있다.
 * 회의에서 만든 할 일(`tasks`)은 행사의 후속 작업이라 남긴다.
 */
export async function deleteMeeting(
  db: Firestore,
  deps: DeleteMeetingDeps,
  meetingId: string,
): Promise<'deleted' | 'notFound' | { blocked: DeleteBlocked }> {
  const ref = db.doc(`meetings/${meetingId}`);
  const snap = await ref.get();
  if (!snap.exists) return 'notFound';
  const { calendar } = meetingSchema.parse({ ...snap.data(), id: meetingId });
  if (calendar?.status === 'created') {
    const blocked = await cancel(db, deps, meetingId, calendar.eventId);
    if (blocked) return { blocked };
  }

  const blocks = (await db.collection(`meetings/${meetingId}/blocks`).get()).docs;
  // 한 batch는 쓰기 500건까지다.
  for (let i = 0; i < blocks.length; i += 500) {
    const batch = db.batch();
    for (const b of blocks.slice(i, i + 500))
      batch.delete(db.doc(`meetings/${meetingId}/blocks/${b.id}`));
    await batch.commit();
  }
  await ref.delete();
  return 'deleted';
}
